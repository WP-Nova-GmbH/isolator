import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordEvent } from '../audit/audit-trail';
import { DB, type Database } from '../db/db.module';
import { assetRepositories, assets, githubInstallations, members, users } from '../db/schema';
import type { CurrentMember } from '../members/current-member';
import { GitHubError, type GitHub } from './github-app';

export const GITHUB = Symbol('GITHUB');

export const connectInput = z.object({
  // The code GitHub sends back once the person has signed in there.
  code: z.string().trim().min(1, 'GitHub sent no code back. Try again.'),
  // The installation GitHub said was just made or changed.
  installationId: z.coerce.number().int().positive('GitHub sent no installation back. Try again.'),
});

/** Explains the App being off on this install, for every route that needs it. */
export function notSetUp() {
  return new ServiceUnavailableException(
    'GitHub isn’t set up on this install of Isolator. Its Operator adds the GitHub App’s keys to isolator.env.',
  );
}

/** GitHub's refusal as a message for the Member, anything else as it is. */
export function fromGitHub(error: unknown, message: string): never {
  if (error instanceof GitHubError)
    throw new BadRequestException(`${message} GitHub says: ${error.message}`);
  throw error;
}

@Injectable()
export class GitHubService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(GITHUB) private readonly github: GitHub | null,
  ) {}

  /** Whether the App is set up, where to install it, and which GitHub accounts are connected. */
  async status(organizationId: string) {
    if (!this.github) return { available: false as const, installations: [] };
    const [app, installations] = await Promise.all([
      this.github.app().catch(() => null),
      this.installations(organizationId),
    ]);
    return {
      available: true as const,
      // Null while GitHub can't be reached or refuses the App's key.
      installUrl: app ? `https://github.com/apps/${app.slug}/installations/new` : null,
      authorizeUrl: app
        ? `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(app.clientId)}`
        : null,
      installations,
    };
  }

  private async installations(organizationId: string) {
    const [rows, linked] = await Promise.all([
      this.db
        .select({
          installationId: githubInstallations.installationId,
          account: githubInstallations.account,
          accountType: githubInstallations.accountType,
          connectedAt: githubInstallations.connectedAt,
          connectedByName: users.name,
        })
        .from(githubInstallations)
        .innerJoin(
          members,
          and(
            eq(members.organizationId, githubInstallations.organizationId),
            eq(members.id, githubInstallations.connectedBy),
          ),
        )
        .innerJoin(users, eq(users.id, members.userId))
        .where(eq(githubInstallations.organizationId, organizationId))
        .orderBy(asc(githubInstallations.account)),
      this.db
        .select({
          installationId: assetRepositories.installationId,
          count: count(),
        })
        .from(assetRepositories)
        .where(eq(assetRepositories.organizationId, organizationId))
        .groupBy(assetRepositories.installationId),
    ]);
    return rows.map((row) => ({
      ...row,
      linkedRepositories:
        linked.find((link) => link.installationId === row.installationId)?.count ?? 0,
    }));
  }

  /**
   * Connects an installation of the App to the Member's Organization. GitHub's word that an
   * installation was made can be forged, so Isolator asks GitHub, as the person who made it,
   * whether they can reach it. Reaching it takes only read access to one of its repositories,
   * so Isolator also needs them to administer every repository it can read: connecting shows the
   * Organization those repositories' Dependabot alerts, which GitHub shows only to administrators.
   */
  async connect(member: CurrentMember, input: z.output<typeof connectInput>) {
    if (!this.github) throw notSetUp();
    const installation = await this.github
      .installationOf(input.code, input.installationId)
      .catch((error: unknown) => fromGitHub(error, 'GitHub didn’t confirm who you are.'));
    if (!installation) {
      throw new ForbiddenException(
        'Your GitHub account can’t reach that installation of Isolator. Sign in on GitHub as someone who can, and try again.',
      );
    }
    if (!installation.administersEveryRepository) {
      throw new ForbiddenException(
        `Connecting shows this Organization the Dependabot alerts of every repository Isolator can read in ${installation.account.login}, and your GitHub account doesn’t administer all of them. Sign in on GitHub as an owner of ${installation.account.login}, and try again.`,
      );
    }
    const { organizationId } = member;
    const [existing] = await this.db
      .select({ account: githubInstallations.account })
      .from(githubInstallations)
      .where(
        and(
          eq(githubInstallations.organizationId, organizationId),
          eq(githubInstallations.installationId, installation.id),
        ),
      );
    // Coming back from changing an installation on GitHub needs nothing more.
    if (existing) return { account: existing.account };
    await this.db.transaction(async (tx) => {
      await tx.insert(githubInstallations).values({
        organizationId,
        installationId: installation.id,
        account: installation.account.login,
        accountType: installation.account.type,
        connectedBy: member.id,
      });
      await recordEvent(tx, member, {
        action: 'organization.github_connected',
        recordType: 'organization',
        recordId: organizationId,
        recordLabel: member.organizationName,
        after: { githubAccount: installation.account.login },
      });
    });
    return { account: installation.account.login };
  }

  /**
   * Isolator stops reading the account's repositories, and their links to assets go. Their scans
   * stay on record. The App stays installed on GitHub until someone there removes it.
   */
  async disconnect(member: CurrentMember, installationId: number) {
    const { organizationId } = member;
    const where = and(
      eq(githubInstallations.organizationId, organizationId),
      eq(githubInstallations.installationId, installationId),
    );
    const [installation] = await this.db.select().from(githubInstallations).where(where);
    if (!installation) throw new NotFoundException('This GitHub account isn’t connected.');
    const linked = await this.db
      .select({
        assetId: assets.id,
        asset: assets.name,
        repository: assetRepositories.fullName,
      })
      .from(assetRepositories)
      .innerJoin(
        assets,
        and(
          eq(assets.organizationId, assetRepositories.organizationId),
          eq(assets.id, assetRepositories.assetId),
        ),
      )
      .where(
        and(
          eq(assetRepositories.organizationId, organizationId),
          eq(assetRepositories.installationId, installationId),
        ),
      );
    await this.db.transaction(async (tx) => {
      // Its repository links go with it.
      await tx.delete(githubInstallations).where(where);
      for (const link of linked) {
        await recordEvent(tx, member, {
          action: 'asset.repository_unlinked',
          recordType: 'asset',
          recordId: link.assetId,
          recordLabel: link.asset,
          before: { repository: link.repository },
          reason: `GitHub account ${installation.account} was disconnected.`,
        });
      }
      await recordEvent(tx, member, {
        action: 'organization.github_disconnected',
        recordType: 'organization',
        recordId: organizationId,
        recordLabel: member.organizationName,
        before: { githubAccount: installation.account },
      });
    });
  }

  /** Every repository the connected accounts let Isolator read, to link one to an asset. */
  async repositories(organizationId: string) {
    if (!this.github) throw notSetUp();
    const github = this.github;
    const installations = await this.db
      .select()
      .from(githubInstallations)
      .where(eq(githubInstallations.organizationId, organizationId))
      .orderBy(asc(githubInstallations.account));
    if (installations.length === 0) {
      throw new ConflictException(
        'No GitHub account is connected yet. An Administrator connects one under Members and settings.',
      );
    }
    const found = await Promise.all(
      installations.map(async (installation) => {
        try {
          const repos = await github.repositories(installation.installationId);
          return repos.map((repo) => ({
            installationId: installation.installationId,
            account: installation.account,
            repositoryId: repo.id,
            fullName: repo.fullName,
            private: repo.private,
            archived: repo.archived,
          }));
        } catch (error) {
          if (error instanceof GitHubError) return [];
          throw error;
        }
      }),
    );
    return found.flat().sort((a, b) => a.fullName.localeCompare(b.fullName));
  }
}

import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { recordEvent } from '../audit/audit-trail';
import { DB, type Database } from '../db/db.module';
import {
  assetRepositories,
  assets,
  findings,
  githubInstallations,
  members,
  scans,
  users,
} from '../db/schema';
import { GitHubError, type GitHub } from '../github/github-app';
import { fromGitHub, GITHUB, notSetUp } from '../github/github.service';
import type { CurrentMember } from '../members/current-member';
import { saveFindings, severityOrder, statusOrder } from '../server-scans/server-scans.service';
import { REPOSITORY_CHECKS, repositoryChecksById, runRepositoryChecks } from './checks';
import { parseSbom, sortAlerts, toAlert, type RepositoryFacts } from './facts';

export const linkInput = z.object({
  installationId: z.coerce.number('Choose a repository.').int().positive('Choose a repository.'),
  repositoryId: z.coerce.number('Choose a repository.').int().positive('Choose a repository.'),
});

/** What the asset register shows of a repository's scans. */
export interface RepositorySummary {
  /** "owner/name". */
  fullName: string | null;
  /** When it was linked. Null once it was unlinked. */
  linkedSince: string | null;
  lastScanAt: string | null;
  failing: number;
  notRun: number;
}

/** Isolator scans each linked repository this often. */
export const SCAN_EVERY_MS = 24 * 60 * 60 * 1000;

const REPOSITORY_CHECK_IDS = REPOSITORY_CHECKS.map((check) => check.id);

/** An asset's repository scans, apart from its server scans. */
const repositoryScansOf = (organizationId: string, assetId: string) =>
  and(
    eq(scans.organizationId, organizationId),
    eq(scans.assetId, assetId),
    eq(scans.source, 'repository'),
  );

/** A link as the scanner needs it. */
export interface LinkToScan {
  organizationId: string;
  assetId: string;
  installationId: number;
  repositoryId: number;
  fullName: string;
}

/**
 * The repository summary of every asset that has one, or of one asset. An asset that was never
 * linked to a repository has no entry.
 */
export async function repositorySummaries(db: Database, organizationId: string, assetId?: string) {
  const [links, latest, counts] = await Promise.all([
    db
      .select({
        assetId: assetRepositories.assetId,
        fullName: assetRepositories.fullName,
        linkedAt: assetRepositories.linkedAt,
      })
      .from(assetRepositories)
      .where(
        and(
          eq(assetRepositories.organizationId, organizationId),
          assetId ? eq(assetRepositories.assetId, assetId) : undefined,
        ),
      ),
    db
      .selectDistinctOn([scans.assetId], {
        assetId: scans.assetId,
        receivedAt: scans.receivedAt,
      })
      .from(scans)
      .where(
        and(
          eq(scans.organizationId, organizationId),
          eq(scans.source, 'repository'),
          assetId ? eq(scans.assetId, assetId) : undefined,
        ),
      )
      .orderBy(scans.assetId, desc(scans.receivedAt)),
    db
      .select({
        assetId: findings.assetId,
        status: findings.status,
        count: count(),
      })
      .from(findings)
      .where(
        and(
          eq(findings.organizationId, organizationId),
          inArray(findings.checkId, REPOSITORY_CHECK_IDS),
          assetId ? eq(findings.assetId, assetId) : undefined,
        ),
      )
      .groupBy(findings.assetId, findings.status),
  ]);
  const summaries = new Map<string, RepositorySummary>();
  const summary = (id: string) => {
    let entry = summaries.get(id);
    if (!entry) {
      entry = {
        fullName: null,
        linkedSince: null,
        lastScanAt: null,
        failing: 0,
        notRun: 0,
      };
      summaries.set(id, entry);
    }
    return entry;
  };
  for (const link of links) {
    const entry = summary(link.assetId);
    entry.fullName = link.fullName;
    entry.linkedSince = link.linkedAt.toISOString();
  }
  for (const scan of latest) summary(scan.assetId).lastScanAt = scan.receivedAt.toISOString();
  for (const row of counts) {
    if (row.status === 'failed') summary(row.assetId).failing = row.count;
    if (row.status === 'not_run') summary(row.assetId).notRun = row.count;
  }
  return summaries;
}

/** Unlinks an asset's repository, in the transaction that retires or deletes it. */
export function removeRepositoryLink(
  tx: Pick<Database, 'delete'>,
  organizationId: string,
  assetId: string,
) {
  return tx
    .delete(assetRepositories)
    .where(
      and(
        eq(assetRepositories.organizationId, organizationId),
        eq(assetRepositories.assetId, assetId),
      ),
    );
}

@Injectable()
export class RepositoryScansService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(GITHUB) private readonly github: GitHub | null,
  ) {}

  /** Links a software asset to the repository holding its source code. A new link replaces it. */
  async link(member: CurrentMember, assetId: string, input: z.output<typeof linkInput>) {
    if (!this.github) throw notSetUp();
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    if (asset.retiredAt) throw new ConflictException('Reinstate this asset to change it.');
    if (asset.type !== 'software') {
      throw new ConflictException('Only a software asset links to a repository.');
    }
    const [installation] = await this.db
      .select({ account: githubInstallations.account })
      .from(githubInstallations)
      .where(
        and(
          eq(githubInstallations.organizationId, organizationId),
          eq(githubInstallations.installationId, input.installationId),
        ),
      );
    if (!installation) throw new NotFoundException('That GitHub account isn’t connected.');
    // Asking GitHub for it proves the installation can read it.
    const repository = await this.github
      .repository(input.installationId, input.repositoryId)
      .catch((error: unknown) => fromGitHub(error, 'Isolator can’t read that repository.'));
    const [existing] = await this.db
      .select({
        fullName: assetRepositories.fullName,
        repositoryId: assetRepositories.repositoryId,
      })
      .from(assetRepositories)
      .where(
        and(
          eq(assetRepositories.organizationId, organizationId),
          eq(assetRepositories.assetId, assetId),
        ),
      );
    if (existing?.repositoryId === repository.id) return { fullName: repository.fullName };
    await this.db.transaction(async (tx) => {
      const values = {
        installationId: input.installationId,
        repositoryId: repository.id,
        fullName: repository.fullName,
        linkedBy: member.id,
        linkedAt: new Date(),
        scanRequestedAt: null,
      };
      await tx
        .insert(assetRepositories)
        .values({ organizationId, assetId, ...values })
        .onConflictDoUpdate({
          target: [assetRepositories.organizationId, assetRepositories.assetId],
          set: values,
        });
      await recordEvent(tx, member, {
        action: 'asset.repository_linked',
        recordType: 'asset',
        recordId: assetId,
        recordLabel: asset.name,
        ...(existing && { before: { repository: existing.fullName } }),
        after: { repository: repository.fullName },
      });
    });
    return { fullName: repository.fullName };
  }

  /** Isolator stops scanning the repository. Its scans and findings stay on record. */
  async unlink(member: CurrentMember, assetId: string) {
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    if (asset.retiredAt) throw new ConflictException('Reinstate this asset to change it.');
    await this.db.transaction(async (tx) => {
      const [removed] = await removeRepositoryLink(tx, organizationId, assetId).returning();
      if (!removed) throw new ConflictException('This asset isn’t linked to a repository.');
      await recordEvent(tx, member, {
        action: 'asset.repository_unlinked',
        recordType: 'asset',
        recordId: assetId,
        recordLabel: asset.name,
        before: { repository: removed.fullName },
      });
    });
  }

  /** Asks for a scan now. The scanner picks it up straight away. */
  async requestScan(member: CurrentMember, assetId: string) {
    if (!this.github) throw notSetUp();
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    if (asset.retiredAt) throw new ConflictException('Reinstate this asset to scan it.');
    const requestedAt = new Date();
    const updated = await this.db
      .update(assetRepositories)
      .set({ scanRequestedAt: requestedAt })
      .where(
        and(
          eq(assetRepositories.organizationId, organizationId),
          eq(assetRepositories.assetId, assetId),
        ),
      )
      .returning();
    if (updated.length === 0) throw new ConflictException('Link a repository first.');
    return { requestedAt };
  }

  /** What an asset's page shows: the linked repository, its latest scan and every check's result. */
  async forAsset(organizationId: string, assetId: string, scanning = false) {
    await this.asset(organizationId, assetId);
    const [[link], [latest], rows, [history]] = await Promise.all([
      this.db
        .select({
          installationId: assetRepositories.installationId,
          repositoryId: assetRepositories.repositoryId,
          fullName: assetRepositories.fullName,
          linkedAt: assetRepositories.linkedAt,
          scanRequestedAt: assetRepositories.scanRequestedAt,
          account: githubInstallations.account,
          linkedByName: users.name,
        })
        .from(assetRepositories)
        .innerJoin(
          githubInstallations,
          and(
            eq(githubInstallations.organizationId, assetRepositories.organizationId),
            eq(githubInstallations.installationId, assetRepositories.installationId),
          ),
        )
        .innerJoin(
          members,
          and(
            eq(members.organizationId, assetRepositories.organizationId),
            eq(members.id, assetRepositories.linkedBy),
          ),
        )
        .innerJoin(users, eq(users.id, members.userId))
        .where(
          and(
            eq(assetRepositories.organizationId, organizationId),
            eq(assetRepositories.assetId, assetId),
          ),
        ),
      this.db
        .select({ receivedAt: scans.receivedAt, facts: scans.facts })
        .from(scans)
        .where(repositoryScansOf(organizationId, assetId))
        .orderBy(desc(scans.receivedAt))
        .limit(1),
      this.db
        .select()
        .from(findings)
        .where(
          and(
            eq(findings.organizationId, organizationId),
            eq(findings.assetId, assetId),
            inArray(findings.checkId, REPOSITORY_CHECK_IDS),
          ),
        ),
      this.db
        .select({ count: count() })
        .from(scans)
        .where(repositoryScansOf(organizationId, assetId)),
    ]);
    const checks = rows
      .flatMap((finding) => {
        const check = repositoryChecksById.get(finding.checkId);
        if (!check) return [];
        return [
          {
            checkId: check.id,
            title: check.title,
            severity: check.severity,
            controls: check.controls,
            remedy: check.remedy,
            status: finding.status,
            detail: finding.detail,
            failingSince: finding.failingSince,
            changedAt: finding.changedAt,
          },
        ];
      })
      .sort(
        (a, b) =>
          statusOrder[a.status] - statusOrder[b.status] ||
          severityOrder[a.severity] - severityOrder[b.severity] ||
          REPOSITORY_CHECK_IDS.indexOf(a.checkId) - REPOSITORY_CHECK_IDS.indexOf(b.checkId),
      );
    return {
      repository: link
        ? {
            installationId: link.installationId,
            repositoryId: link.repositoryId,
            fullName: link.fullName,
            account: link.account,
            linkedAt: link.linkedAt,
            linkedByName: link.linkedByName,
          }
        : null,
      scanRequestedAt: link?.scanRequestedAt ?? null,
      // The scanner is reading it from GitHub right now.
      scanning,
      scanCount: history.count,
      lastScan: latest?.facts
        ? {
            receivedAt: latest.receivedAt,
            ...(latest.facts as RepositoryFacts),
          }
        : null,
      checks,
    };
  }

  /**
   * Every linked repository due a scan, in every Organization: none yet, none for a day, none
   * since it was linked, or a Member asked for one since the last. This is the scanner's one
   * lookup across Organizations; each scan it then runs is scoped to the link's Organization.
   */
  async due(now = new Date()): Promise<LinkToScan[]> {
    const [links, latest] = await Promise.all([
      this.db
        .select({
          organizationId: assetRepositories.organizationId,
          assetId: assetRepositories.assetId,
          installationId: assetRepositories.installationId,
          repositoryId: assetRepositories.repositoryId,
          fullName: assetRepositories.fullName,
          linkedAt: assetRepositories.linkedAt,
          scanRequestedAt: assetRepositories.scanRequestedAt,
        })
        .from(assetRepositories)
        .innerJoin(
          assets,
          and(
            eq(assets.organizationId, assetRepositories.organizationId),
            eq(assets.id, assetRepositories.assetId),
          ),
        )
        .where(and(isNull(assets.retiredAt), isNull(assets.deletedAt))),
      this.db
        .selectDistinctOn([scans.organizationId, scans.assetId], {
          organizationId: scans.organizationId,
          assetId: scans.assetId,
          receivedAt: scans.receivedAt,
        })
        .from(scans)
        .where(eq(scans.source, 'repository'))
        .orderBy(scans.organizationId, scans.assetId, desc(scans.receivedAt)),
    ]);
    const last = new Map(
      latest.map((scan) => [`${scan.organizationId} ${scan.assetId}`, scan.receivedAt]),
    );
    return links
      .filter((link) => {
        const lastScanAt = last.get(`${link.organizationId} ${link.assetId}`);
        return (
          !lastScanAt ||
          now.getTime() - lastScanAt.getTime() >= SCAN_EVERY_MS ||
          link.linkedAt > lastScanAt ||
          (link.scanRequestedAt !== null && link.scanRequestedAt > lastScanAt)
        );
      })
      .map(({ linkedAt: _linkedAt, scanRequestedAt: _requestedAt, ...link }) => link);
  }

  /** Reads the repository from GitHub, runs the checks and records the scan. */
  async scan(link: LinkToScan, scannedAt = new Date()) {
    const facts = await this.collect(link);
    const results = runRepositoryChecks(facts, scannedAt);
    const { organizationId, assetId } = link;
    await this.db.transaction(async (tx) => {
      // Unlinked or linked to another repository while GitHub answered: this scan is stale.
      const [current] = await tx
        .select({ repositoryId: assetRepositories.repositoryId })
        .from(assetRepositories)
        .where(
          and(
            eq(assetRepositories.organizationId, organizationId),
            eq(assetRepositories.assetId, assetId),
          ),
        )
        .for('update');
      if (current?.repositoryId !== link.repositoryId) return;
      // GitHub knows it by a new name after a rename or a move.
      if (facts.repository && facts.repository.fullName !== link.fullName) {
        await tx
          .update(assetRepositories)
          .set({ fullName: facts.repository.fullName })
          .where(
            and(
              eq(assetRepositories.organizationId, organizationId),
              eq(assetRepositories.assetId, assetId),
            ),
          );
      }
      // Only the latest scan keeps everything GitHub listed.
      await tx
        .update(scans)
        .set({ facts: null })
        .where(and(repositoryScansOf(organizationId, assetId), isNotNull(scans.facts)));
      const [scan] = await tx
        .insert(scans)
        .values({
          organizationId,
          assetId,
          source: 'repository',
          receivedAt: scannedAt,
          packageCount: facts.dependencies?.length ?? 0,
          facts,
          results: Object.fromEntries([...results].map(([id, result]) => [id, result.status])),
        })
        .returning({ id: scans.id });
      await saveFindings(tx, organizationId, assetId, scan.id, results, scannedAt);
    });
    return results;
  }

  /**
   * What GitHub says about the repository. A refusal becomes part of the facts, so the checks it
   * stops show as not run, never as passing.
   */
  private async collect(link: LinkToScan): Promise<RepositoryFacts> {
    const github = this.github;
    const facts: RepositoryFacts = {
      repository: null,
      error: null,
      dependencies: null,
      dependenciesError: null,
      alerts: null,
      alertsOff: false,
      alertsError: null,
    };
    if (!github) {
      facts.error = 'GitHub isn’t set up on this install of Isolator any more.';
      return facts;
    }
    try {
      const repository = await github.repository(link.installationId, link.repositoryId);
      facts.repository = {
        fullName: repository.fullName,
        url: repository.url,
        defaultBranch: repository.defaultBranch,
        private: repository.private,
        archived: repository.archived,
        pushedAt: repository.pushedAt,
      };
    } catch (error) {
      // GitHub down or busy says nothing about the repository: the scanner tries again later,
      // and the last scan's Findings stand meanwhile.
      if (!(error instanceof GitHubError) || error.transient) throw error;
      facts.error =
        error.status === 404
          ? `Isolator can’t read ${link.fullName} any more. On GitHub, give the Isolator app access to it again, or link another repository.`
          : `GitHub didn’t show ${link.fullName}: ${error.message}`;
      return facts;
    }
    const fullName = facts.repository.fullName;
    await Promise.all([
      github
        .sbom(link.installationId, fullName)
        .then((document) => {
          facts.dependencies = parseSbom(document);
        })
        .catch((error: unknown) => {
          if (!(error instanceof Error)) throw error;
          facts.dependenciesError =
            error instanceof GitHubError && error.status === 404
              ? 'GitHub lists no dependencies: its dependency graph is off for this repository. Turn it on under Code security in the repository’s settings.'
              : `GitHub didn’t list the dependencies: ${error.message}`;
        }),
      github
        .openAlerts(link.installationId, fullName)
        .then((alerts) => {
          facts.alerts = sortAlerts(alerts.map(toAlert));
        })
        .catch((error: unknown) => {
          if (!(error instanceof GitHubError) || error.transient) throw error;
          if (error.status === 403 && /disabled/i.test(error.message)) facts.alertsOff = true;
          else facts.alertsError = `GitHub didn’t list the Dependabot alerts: ${error.message}`;
        }),
    ]);
    return facts;
  }

  private async asset(organizationId: string, id: string) {
    const [asset] = await this.db
      .select({
        name: assets.name,
        type: assets.type,
        retiredAt: assets.retiredAt,
      })
      .from(assets)
      .where(
        and(eq(assets.organizationId, organizationId), eq(assets.id, id), isNull(assets.deletedAt)),
      );
    if (!asset) throw new NotFoundException('This asset does not exist.');
    return asset;
  }
}

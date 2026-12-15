import { generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { AssetsService, type AssetInput } from '../assets/assets.service';
import { AuditTrailService } from '../audit/audit-trail';
import { createDb } from '../db/client';
import { members, organizations, scans, users } from '../db/schema';
import {
  GitHubApp,
  gitHubAppConfig,
  GitHubError,
  type GitHub,
  type GitHubRepository,
  type ReachedInstallation,
} from '../github/github-app';
import { GitHubService } from '../github/github.service';
import type { CurrentMember } from '../members/current-member';
import { ServerScansService } from '../server-scans/server-scans.service';
import { testDatabaseUrl } from '../test/database';
import { REPOSITORY_CHECKS, runRepositoryChecks } from './checks';
import { parsePurl, parseSbom, toAlert, type GitHubAlert, type RepositoryFacts } from './facts';
import { RepositoryScansService } from './repository-scans.service';

const scannedAt = new Date('2026-11-06T12:00:00Z');

const sbom = {
  SPDXID: 'SPDXRef-DOCUMENT',
  packages: [
    {
      SPDXID: 'SPDXRef-github-wp-nova-shop-main',
      name: 'com.github.wp-nova/shop',
      versionInfo: 'main',
      externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:github/wp-nova/shop@main' }],
    },
    {
      SPDXID: 'SPDXRef-npm-lodash-4.17.20',
      name: 'npm:lodash',
      versionInfo: '4.17.20',
      externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:npm/lodash@4.17.20' }],
    },
    {
      SPDXID: 'SPDXRef-npm-types-node-22.1.0',
      name: 'npm:@types/node',
      versionInfo: '22.1.0',
      externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:npm/%40types/node@22.1.0' }],
    },
    // The same package twice, from two lock files.
    {
      SPDXID: 'SPDXRef-npm-lodash-4.17.20-2',
      name: 'npm:lodash',
      versionInfo: '4.17.20',
      externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:npm/lodash@4.17.20' }],
    },
    {
      SPDXID: 'SPDXRef-pip-requests',
      name: 'pip:requests',
      versionInfo: '2.31.0',
      externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:pypi/requests@2.31.0' }],
    },
  ],
  relationships: [
    {
      spdxElementId: 'SPDXRef-DOCUMENT',
      relationshipType: 'DESCRIBES',
      relatedSpdxElement: 'SPDXRef-github-wp-nova-shop-main',
    },
  ],
};

const DAY = 24 * 60 * 60 * 1000;

function alert(
  number: number,
  name: string,
  severity: string,
  // Opened a few days ago, so it isn't old yet.
  createdAt = new Date(Date.now() - 5 * DAY).toISOString(),
): GitHubAlert {
  return {
    number,
    html_url: `https://github.com/wp-nova/shop/security/dependabot/${number}`,
    created_at: createdAt,
    dependency: { package: { ecosystem: 'npm', name }, manifest_path: 'package-lock.json' },
    security_advisory: {
      ghsa_id: `GHSA-000${number}`,
      cve_id: null,
      summary: `${name} is vulnerable`,
      severity,
    },
    security_vulnerability: {
      severity,
      vulnerable_version_range: '< 4.17.21',
      first_patched_version: { identifier: '4.17.21' },
    },
  };
}

function facts(overrides: Partial<RepositoryFacts> = {}): RepositoryFacts {
  return {
    repository: {
      fullName: 'wp-nova/shop',
      url: 'https://github.com/wp-nova/shop',
      defaultBranch: 'main',
      private: true,
      archived: false,
      pushedAt: null,
    },
    error: null,
    dependencies: [],
    dependenciesError: null,
    alerts: [],
    alertsOff: false,
    alertsError: null,
    ...overrides,
  };
}

const statuses = (found: RepositoryFacts) =>
  Object.fromEntries(
    [...runRepositoryChecks(found, scannedAt)].map(([id, result]) => [id, result.status]),
  );

describe('reading what GitHub lists', () => {
  it('reads the dependencies, without the repository itself and each once', () => {
    expect(parseSbom({ sbom })).toEqual([
      { ecosystem: 'npm', name: '@types/node', version: '22.1.0' },
      { ecosystem: 'npm', name: 'lodash', version: '4.17.20' },
      { ecosystem: 'pip', name: 'requests', version: '2.31.0' },
    ]);
  });

  it('names packages as Dependabot does', () => {
    expect(parsePurl('pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1')).toEqual({
      ecosystem: 'maven',
      name: 'org.apache.logging.log4j:log4j-core',
      version: '2.14.1',
    });
    expect(parsePurl('pkg:githubactions/actions/checkout@4')).toMatchObject({
      ecosystem: 'actions',
      name: 'actions/checkout',
    });
    expect(parsePurl('pkg:golang/github.com/gin-gonic/gin@v1.9.0')).toMatchObject({
      ecosystem: 'go',
      name: 'github.com/gin-gonic/gin',
    });
  });

  it('refuses anything that is not a dependency list', () => {
    expect(() => parseSbom({ message: 'Not Found' })).toThrow('can’t read');
  });

  it('reads an alert, with GitHub’s old name for medium', () => {
    expect(toAlert(alert(4, 'minimist', 'moderate'))).toMatchObject({
      package: 'minimist',
      severity: 'medium',
      advisoryId: 'GHSA-0004',
      patchedVersion: '4.17.21',
    });
  });
});

describe('the repository checks', () => {
  it('pass a repository without open alerts', () => {
    expect(statuses(facts())).toEqual({
      'repo-critical-vulnerabilities': 'passed',
      'repo-high-vulnerabilities': 'passed',
      'repo-old-vulnerabilities': 'passed',
      'repo-dependabot-alerts': 'passed',
    });
  });

  it('fail on open critical and high alerts, and on old medium ones', () => {
    const found = runRepositoryChecks(
      facts({
        alerts: [
          alert(1, 'lodash', 'critical'),
          alert(2, 'minimist', 'high'),
          alert(3, 'qs', 'high'),
          alert(4, 'semver', 'medium', '2026-06-01T00:00:00Z'),
          alert(5, 'debug', 'low'),
        ].map(toAlert),
      }),
      scannedAt,
    );
    expect(found.get('repo-critical-vulnerabilities')).toEqual({
      status: 'failed',
      detail: '1 open critical vulnerability: lodash (GHSA-0001).',
    });
    expect(found.get('repo-high-vulnerabilities')?.detail).toBe(
      '2 open high vulnerabilities: minimist (GHSA-0002) and qs (GHSA-0003).',
    );
    expect(found.get('repo-old-vulnerabilities')).toEqual({
      status: 'failed',
      detail: '1 open for more than 90 days: semver (GHSA-0004).',
    });
    expect(found.get('repo-dependabot-alerts')?.status).toBe('passed');
  });

  it('don’t pass when Dependabot alerts are off or GitHub can’t be read', () => {
    expect(statuses(facts({ alerts: null, alertsOff: true }))).toEqual({
      'repo-critical-vulnerabilities': 'not_run',
      'repo-high-vulnerabilities': 'not_run',
      'repo-old-vulnerabilities': 'not_run',
      'repo-dependabot-alerts': 'failed',
    });
    const unreadable = facts({ repository: null, error: 'Gone.', alerts: null });
    expect(Object.values(statuses(unreadable))).toEqual(REPOSITORY_CHECKS.map(() => 'not_run'));
  });

  it('each have their own ID, apart from server checks, and name controls by reference only', () => {
    expect(new Set(REPOSITORY_CHECKS.map((check) => check.id)).size).toBe(REPOSITORY_CHECKS.length);
    for (const check of REPOSITORY_CHECKS) {
      expect(check.id).toMatch(/^repo-/);
      for (const ref of check.controls) expect(ref).toMatch(/^A\.[5-8]\.\d+$/);
    }
  });
});

/** Answers fetch from a table of "METHOD url" to JSON bodies, and notes every request. */
function answerFetch(answers: Record<string, unknown>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const request = `${init?.method ?? 'GET'} ${url}`;
    asked.push(request);
    return Promise.resolve(
      request in answers ? Response.json(answers[request]) : new Response(null, { status: 404 }),
    );
  });
  return asked;
}

describe('the GitHub App', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is off until all three settings are there', () => {
    expect(gitHubAppConfig({})).toBeNull();
    expect(() => gitHubAppConfig({ GITHUB_APP_CLIENT_ID: 'Iv1.x' })).toThrow('together');
  });

  it('signs in to GitHub as itself with a short-lived token', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
    const config = gitHubAppConfig({
      GITHUB_APP_CLIENT_ID: 'Iv23.isolator',
      GITHUB_APP_CLIENT_SECRET: 'secret',
      // As an env file holds it, on one line.
      GITHUB_APP_PRIVATE_KEY: pem.replace(/\n/g, '\\n'),
    })!;
    const app = new GitHubApp(config) as unknown as { jwt(now: number): string };
    const now = Date.parse('2026-11-06T12:00:00Z');
    const [header, payload, signature] = app.jwt(now).split('.');
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
      iat: now / 1000 - 60,
      exp: now / 1000 + 540,
      iss: 'Iv23.isolator',
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${header}.${payload}`),
        publicKey,
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
  });

  it('lets only someone who administers every repository it reads connect an installation', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const app = new GitHubApp({
      clientId: 'Iv23.isolator',
      clientSecret: 'secret',
      privateKey: privateKey.export({ type: 'pkcs1', format: 'pem' }).toString(),
    });
    const site = { id: 2, full_name: 'acme/site' };
    const github = (adminOfSite: boolean) => ({
      'POST https://github.com/login/oauth/access_token': { access_token: 'person' },
      'GET https://api.github.com/user/installations?per_page=100': {
        installations: [{ id: 7, account: { login: 'acme', type: 'Organization', id: 1 } }],
      },
      // A collaborator who can read one repository reaches the installation too.
      'GET https://api.github.com/user/installations/7/repositories?per_page=100': {
        repositories: [
          { id: 1, full_name: 'acme/shop', permissions: { admin: true, pull: true } },
          { ...site, permissions: { admin: adminOfSite, pull: true } },
        ],
      },
      'POST https://api.github.com/app/installations/7/access_tokens': {
        token: 'installation',
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      },
      'GET https://api.github.com/installation/repositories?per_page=100': {
        repositories: [{ id: 1, full_name: 'acme/shop' }, site],
      },
      'DELETE https://api.github.com/applications/Iv23.isolator/token': {},
    });

    const asked = answerFetch(github(false));
    expect(await app.installationOf('code', 7)).toEqual({
      id: 7,
      account: { login: 'acme', type: 'Organization' },
      administersEveryRepository: false,
    });
    expect(asked.at(-1)).toBe('DELETE https://api.github.com/applications/Iv23.isolator/token');
    expect(await app.installationOf('code', 8)).toBeNull();

    answerFetch(github(true));
    expect(await app.installationOf('code', 7)).toMatchObject({ administersEveryRepository: true });
  });

  it('counts GitHub being out of reach as an outage, not as an answer', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const app = new GitHubApp({
      clientId: 'Iv23.isolator',
      clientSecret: 'secret',
      privateKey: privateKey.export({ type: 'pkcs1', format: 'pem' }).toString(),
    });
    vi.stubGlobal('fetch', () =>
      Promise.reject(new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') })),
    );
    const error = await app.repository(7, 1).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GitHubError);
    expect((error as GitHubError).status).toBe(0);
    expect((error as GitHubError).transient).toBe(true);
    expect((error as GitHubError).message).toContain('ECONNREFUSED');
  });
});

/** GitHub as the tests need it: who can reach which installation, and what each repo holds. */
class FakeGitHub implements GitHub {
  reachable = new Map<string, ReachedInstallation[]>();
  repos = new Map<number, GitHubRepository[]>();
  sboms = new Map<string, unknown>();
  alerts = new Map<string, GitHubAlert[] | GitHubError>();

  app() {
    return Promise.resolve({ slug: 'isolator', clientId: 'Iv23.isolator' });
  }

  installationOf(code: string, installationId: number) {
    const found = this.reachable.get(code);
    return found
      ? Promise.resolve(found.find(({ id }) => id === installationId) ?? null)
      : Promise.reject(new GitHubError(400, 'The code passed is incorrect or expired.'));
  }

  repositories(installationId: number) {
    return Promise.resolve(this.repos.get(installationId) ?? []);
  }

  repository(installationId: number, repositoryId: number) {
    const repo = this.repos.get(installationId)?.find(({ id }) => id === repositoryId);
    return repo ? Promise.resolve(repo) : Promise.reject(new GitHubError(404, 'Not Found'));
  }

  sbom(_installationId: number, fullName: string) {
    const found = this.sboms.get(fullName);
    return found ? Promise.resolve(found) : Promise.reject(new GitHubError(404, 'Not Found'));
  }

  openAlerts(_installationId: number, fullName: string) {
    const found = this.alerts.get(fullName) ?? [];
    return found instanceof GitHubError ? Promise.reject(found) : Promise.resolve(found);
  }
}

function repo(id: number, fullName: string): GitHubRepository {
  return {
    id,
    fullName,
    url: `https://github.com/${fullName}`,
    defaultBranch: 'main',
    private: true,
    archived: false,
    pushedAt: '2026-11-05T09:00:00Z',
  };
}

const { db, client } = createDb(testDatabaseUrl());
const trail = new AuditTrailService(db);
const assets = new AssetsService(db, trail);
const github = new FakeGitHub();
const connections = new GitHubService(db, github);
const service = new RepositoryScansService(db, github);

afterAll(() => client.end());

let nextInstallation = 1000;

/** An Organization with an Administrator, and a GitHub account that installed the App. */
async function organization() {
  const [org] = await db.insert(organizations).values({ name: 'Test' }).returning();
  const [user] = await db
    .insert(users)
    .values({ name: 'Admin', email: `${randomUUID()}@example.com` })
    .returning();
  const [member] = await db
    .insert(members)
    .values({ organizationId: org.id, userId: user.id, role: 'administrator' })
    .returning();
  const admin: CurrentMember = {
    id: member.id,
    organizationId: org.id,
    organizationName: 'Test',
    name: 'Admin',
    email: user.email,
    role: member.role,
  };
  const installationId = nextInstallation++;
  const shop = repo(installationId * 10, `acme-${installationId}/shop`);
  const account = { login: `acme-${installationId}`, type: 'Organization' };
  github.reachable.set(`code-${installationId}`, [
    { id: installationId, account, administersEveryRepository: true },
  ]);
  github.repos.set(installationId, [
    shop,
    repo(installationId * 10 + 1, `acme-${installationId}/site`),
  ]);
  github.sboms.set(shop.fullName, { sbom });
  github.alerts.set(shop.fullName, [alert(1, 'lodash', 'critical'), alert(2, 'minimist', 'high')]);
  return { id: org.id, admin, installationId, shop };
}

function software(ownerId: string): AssetInput {
  return {
    name: 'Shop',
    type: 'software',
    status: 'operational',
    classification: 'confidential',
    ownerId,
    technicalOwnerId: null,
    location: '',
    address: '',
    validation: 'validated',
    source: '',
    notes: '',
  };
}

describe('connecting GitHub', () => {
  it('connects an installation the person on GitHub can reach, once', async () => {
    const org = await organization();
    const code = `code-${org.installationId}`;
    expect(
      await connections.connect(org.admin, { code, installationId: org.installationId }),
    ).toEqual({ account: `acme-${org.installationId}` });
    // Back again from changing the installation on GitHub.
    await connections.connect(org.admin, { code, installationId: org.installationId });

    const status = await connections.status(org.id);
    expect(status).toMatchObject({
      available: true,
      installUrl: 'https://github.com/apps/isolator/installations/new',
    });
    expect(status.installations).toEqual([
      expect.objectContaining({
        installationId: org.installationId,
        account: `acme-${org.installationId}`,
        connectedByName: 'Admin',
        linkedRepositories: 0,
      }),
    ]);
    const events = await trail.forRecord(org.id, org.id);
    expect(events.map((event) => event.action)).toEqual(['organization.github_connected']);
  });

  it('refuses an installation the person can’t reach, such as another Organization’s', async () => {
    const theirs = await organization();
    const ours = await organization();
    await expect(
      connections.connect(ours.admin, {
        code: `code-${ours.installationId}`,
        installationId: theirs.installationId,
      }),
    ).rejects.toThrow('can’t reach that installation');
    await expect(
      connections.connect(ours.admin, { code: 'stale', installationId: ours.installationId }),
    ).rejects.toThrow('GitHub says: The code passed is incorrect or expired.');
    expect((await connections.status(ours.id)).installations).toEqual([]);
  });

  it('refuses someone who doesn’t administer every repository the installation can read', async () => {
    const org = await organization();
    const account = { login: `acme-${org.installationId}`, type: 'Organization' };
    github.reachable.set('code-collaborator', [
      { id: org.installationId, account, administersEveryRepository: false },
    ]);
    await expect(
      connections.connect(org.admin, {
        code: 'code-collaborator',
        installationId: org.installationId,
      }),
    ).rejects.toThrow(`Sign in on GitHub as an owner of acme-${org.installationId}`);
    expect((await connections.status(org.id)).installations).toEqual([]);
  });

  it('says so when this install has no GitHub App', async () => {
    const org = await organization();
    expect(await new GitHubService(db, null).status(org.id)).toEqual({
      available: false,
      installations: [],
    });
  });
});

async function linked() {
  const org = await organization();
  await connections.connect(org.admin, {
    code: `code-${org.installationId}`,
    installationId: org.installationId,
  });
  const { id } = await assets.create(org.admin, software(org.admin.id));
  await service.link(org.admin, id, {
    installationId: org.installationId,
    repositoryId: org.shop.id,
  });
  const [link] = (await service.due()).filter((due) => due.assetId === id);
  // Isolator scans after the link is made.
  return { ...org, assetId: id, link, at: new Date() };
}

describe('scanning a repository', () => {
  it('links a software asset, is due at once, and records what it found', async () => {
    const org = await linked();
    expect(org.link).toEqual({
      organizationId: org.id,
      assetId: org.assetId,
      installationId: org.installationId,
      repositoryId: org.shop.id,
      fullName: org.shop.fullName,
    });
    await service.scan(org.link, org.at);

    const scan = await service.forAsset(org.id, org.assetId);
    expect(scan.repository).toMatchObject({
      fullName: org.shop.fullName,
      account: `acme-${org.installationId}`,
      linkedByName: 'Admin',
    });
    expect(scan.lastScan).toMatchObject({
      repository: { defaultBranch: 'main' },
      dependencies: expect.arrayContaining([
        { ecosystem: 'npm', name: 'lodash', version: '4.17.20' },
      ]),
      alerts: [
        expect.objectContaining({ package: 'lodash', severity: 'critical' }),
        expect.objectContaining({ package: 'minimist', severity: 'high' }),
      ],
    });
    expect(scan.checks.map((check) => [check.checkId, check.status])).toEqual([
      ['repo-critical-vulnerabilities', 'failed'],
      ['repo-high-vulnerabilities', 'failed'],
      ['repo-dependabot-alerts', 'passed'],
      ['repo-old-vulnerabilities', 'passed'],
    ]);

    const [listed] = await assets.list(org.id);
    expect(listed.repository).toMatchObject({ fullName: org.shop.fullName, failing: 2 });
    expect(listed.server).toBeNull();
    expect(listed.attention).toEqual(['2 repository checks fail']);
    expect((await assets.get(org.id, org.assetId)).history[0]).toMatchObject({
      action: 'asset.repository_linked',
      after: { repository: org.shop.fullName },
    });
    // Scanned today, so not due again until tomorrow.
    expect((await service.due(org.at)).map((due) => due.assetId)).not.toContain(org.assetId);
  });

  it('keeps when a check started failing, and the full facts of the latest scan only', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    const nextDay = new Date(org.at.getTime() + DAY);
    expect((await service.due(nextDay)).map((due) => due.assetId)).toContain(org.assetId);
    github.alerts.set(org.shop.fullName, [alert(1, 'lodash', 'critical')]);
    await service.scan(org.link, nextDay);

    const { checks, scanCount } = await service.forAsset(org.id, org.assetId);
    expect(scanCount).toBe(2);
    const byId = new Map(checks.map((check) => [check.checkId, check]));
    expect(byId.get('repo-critical-vulnerabilities')).toMatchObject({
      status: 'failed',
      failingSince: org.at,
    });
    expect(byId.get('repo-high-vulnerabilities')).toMatchObject({
      status: 'passed',
      changedAt: nextDay,
    });
    const kept = await db
      .select({ facts: scans.facts })
      .from(scans)
      .where(and(eq(scans.organizationId, org.id), eq(scans.assetId, org.assetId)))
      .orderBy(scans.receivedAt);
    expect(kept.map((scan) => scan.facts !== null)).toEqual([false, true]);
  });

  it('records what it couldn’t read as not run, never as passing', async () => {
    const org = await linked();
    github.alerts.set(
      org.shop.fullName,
      new GitHubError(403, 'Dependabot alerts are disabled for this repository.'),
    );
    github.sboms.delete(org.shop.fullName);
    await service.scan(org.link, org.at);
    const scan = await service.forAsset(org.id, org.assetId);
    expect(scan.lastScan).toMatchObject({ alertsOff: true, dependencies: null });
    expect(scan.lastScan?.dependenciesError).toContain('dependency graph is off');
    expect(scan.checks[0]).toMatchObject({ checkId: 'repo-dependabot-alerts', status: 'failed' });

    // The App lost access to the repository on GitHub.
    github.repos.set(org.installationId, []);
    await service.scan(org.link, new Date(org.at.getTime() + 1000));
    const after = await service.forAsset(org.id, org.assetId);
    expect(after.checks.every((check) => check.status === 'not_run')).toBe(true);
    expect(after.lastScan?.error).toContain('can’t read');
  });

  it('keeps the date a check started failing through scans where it couldn’t run', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    const repos = github.repos.get(org.installationId)!;
    github.repos.set(org.installationId, []);
    await service.scan(org.link, new Date(org.at.getTime() + DAY));
    github.repos.set(org.installationId, repos);
    await service.scan(org.link, new Date(org.at.getTime() + 2 * DAY));

    const { checks } = await service.forAsset(org.id, org.assetId);
    expect(checks.find((check) => check.checkId === 'repo-critical-vulnerabilities')).toMatchObject(
      { status: 'failed', failingSince: org.at },
    );
  });

  it('tries again later when GitHub is down or busy, and keeps the last scan meanwhile', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    const later = new Date(org.at.getTime() + DAY);
    for (const outage of [
      new GitHubError(0, 'GitHub couldn’t be reached: ECONNREFUSED'),
      new GitHubError(503, 'Service Unavailable'),
      new GitHubError(429, 'Too Many Requests'),
      new GitHubError(403, 'API rate limit exceeded for installation.'),
    ]) {
      expect(outage.transient).toBe(true);
      github.alerts.set(org.shop.fullName, outage);
      await expect(service.scan(org.link, later)).rejects.toBe(outage);
    }
    expect(new GitHubError(404, 'Not Found').transient).toBe(false);

    const { checks, scanCount } = await service.forAsset(org.id, org.assetId);
    expect(scanCount).toBe(1);
    expect(checks.filter((check) => check.status === 'failed')).toHaveLength(2);
  });

  it('only links a software asset, through its own Organization’s GitHub account', async () => {
    const theirs = await linked();
    const ours = await organization();
    const { id } = await assets.create(ours.admin, software(ours.admin.id));
    await expect(
      service.link(ours.admin, id, {
        installationId: theirs.installationId,
        repositoryId: theirs.shop.id,
      }),
    ).rejects.toThrow('isn’t connected');
    await expect(service.forAsset(ours.id, theirs.assetId)).rejects.toThrow('does not exist');

    const server = await assets.create(theirs.admin, {
      ...software(theirs.admin.id),
      type: 'hardware',
    });
    await expect(
      service.link(theirs.admin, server.id, {
        installationId: theirs.installationId,
        repositoryId: theirs.shop.id,
      }),
    ).rejects.toThrow('Only a software asset');
  });

  it('keeps a server’s scans and a repository’s apart on the same asset', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    const servers = new ServerScansService(db);
    await servers.setUp(org.admin, org.assetId);
    expect((await servers.forAsset(org.id, org.assetId)).checks).toEqual([]);
    const [listed] = await assets.list(org.id);
    expect(listed.server).toMatchObject({ failing: 0, lastScanAt: null });
    expect(listed.repository).toMatchObject({ failing: 2 });
  });

  it('stops scanning once unlinked, retired or disconnected, and keeps its scans', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    await service.unlink(org.admin, org.assetId);
    expect((await service.forAsset(org.id, org.assetId)).repository).toBeNull();
    expect((await service.due()).map((due) => due.assetId)).not.toContain(org.assetId);
    // A scan that was under way when it was unlinked is dropped.
    await service.scan(org.link, new Date(org.at.getTime() + 1000));
    expect((await service.forAsset(org.id, org.assetId)).scanCount).toBe(1);

    const again = await linked();
    await assets.retire(again.admin, again.assetId, 'Replaced by the new shop.');
    expect((await service.forAsset(again.id, again.assetId)).repository).toBeNull();

    const third = await linked();
    await connections.disconnect(third.admin, third.installationId);
    expect((await service.forAsset(third.id, third.assetId)).repository).toBeNull();
    expect((await assets.get(third.id, third.assetId)).history[0]).toMatchObject({
      action: 'asset.repository_unlinked',
      reason: `GitHub account acme-${third.installationId} was disconnected.`,
    });
  });

  it('is due again when a Member asks for a scan', async () => {
    const org = await linked();
    await service.scan(org.link, org.at);
    expect((await service.due()).map((due) => due.assetId)).not.toContain(org.assetId);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await service.requestScan(org.admin, org.assetId);
    expect((await service.due()).map((due) => due.assetId)).toContain(org.assetId);
  });
});

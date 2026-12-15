import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  assetAttention,
  assetInput,
  AssetsService,
  type AssetInput,
} from '../assets/assets.service';
import { AuditTrailService } from '../audit/audit-trail';
import { createDb } from '../db/client';
import { members, organizations, scans, users } from '../db/schema';
import type { CurrentMember } from '../members/current-member';
import { testDatabaseUrl } from '../test/database';
import { CHECKS, runChecks } from './checks';
import { supportEnds } from './os-lifecycle';
import { compareVersions, parseReport } from './report';
import { SERVER_SCAN_SCRIPT } from './script';
import { ServerScansService } from './server-scans.service';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

// The Ubuntu fixture's package lists were downloaded at 2026-11-05 19:53:59 UTC.
const scannedAt = new Date('2026-11-05T20:00:00Z');

/** A report with only the given sections, after the header. */
function report(sections: Record<string, string>) {
  return [
    '@@isolator-scan 1',
    ...Object.entries(sections).map(([name, body]) => `@@isolator ${name}\n${body}`),
  ].join('\n');
}

function results(text: string, at = scannedAt) {
  return Object.fromEntries(
    [...runChecks(parseReport(text, at), at)].map(([id, result]) => [id, result.status]),
  );
}

describe('the scan script', () => {
  it('has no template placeholders or backticks left in it', () => {
    expect(SERVER_SCAN_SCRIPT).not.toMatch(/\$\{|`/);
    expect(SERVER_SCAN_SCRIPT.startsWith('#!/bin/sh\n')).toBe(true);
  });

  it('is a shell script sh can read', () => {
    expect(spawnSync('sh', ['-n'], { input: SERVER_SCAN_SCRIPT }).status).toBe(0);
  });

  it('refuses a token on the command line, which sudo would log', () => {
    const run = spawnSync('sh', ['-s', 'install', 'https://isolator.example.com', 'isc_token'], {
      input: SERVER_SCAN_SCRIPT,
      encoding: 'utf8',
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('give only the address');
  });
});

describe('release support', () => {
  it('knows old releases, so a server running one fails the check instead of it not running', () => {
    const ends = (id: string, versionId: string, name = id) =>
      supportEnds({ id, idLike: [], versionId, name });
    expect(ends('ubuntu', '14.04')).toBe('2019-04-30');
    expect(ends('ubuntu', '23.10')).toBe('2024-07-31');
    expect(ends('debian', '8')).toBe('2020-06-30');
    expect(ends('rhel', '6.10')).toBe('2020-11-30');
    expect(ends('centos', '6.10', 'CentOS Linux')).toBe('2020-11-30');
    expect(ends('amzn', '2018.03', 'Amazon Linux AMI')).toBe('2023-12-31');
    expect(ends('amzn', '2023', 'Amazon Linux')).toBe('2029-06-30');
    expect(ends('ubuntu', '99.04')).toBeNull();
  });
});

describe('reading a report', () => {
  it('reads an Ubuntu server', () => {
    const facts = parseReport(fixture('ubuntu-22.04.txt'), scannedAt);
    expect(facts).toMatchObject({
      root: true,
      os: { id: 'ubuntu', versionId: '22.04', name: 'Ubuntu 22.04.5 LTS' },
      kernel: '7.0.14-linuxkit',
      architecture: 'aarch64',
      addresses: ['172.17.0.4'],
      packageManager: 'dpkg',
      pendingUpdates: 3,
      autoUpdates: { enabled: true },
      ssh: { installed: true, settings: { permitrootlogin: 'without-password' } },
      firewall: { active: false },
      timeSynchronized: null,
    });
    expect(facts.packages).toContainEqual({
      name: 'openssh-server',
      version: '1:8.9p1-3ubuntu0.18',
    });
    expect(facts.securityUpdates).toEqual(['libapt-pkg6.0', 'apt', 'libpcre2-8-0']);
    expect(facts.listening).toEqual([
      { protocol: 'tcp', address: '0.0.0.0', port: 22, process: 'sshd' },
      { protocol: 'tcp', address: '::', port: 22, process: 'sshd' },
      { protocol: 'tcp', address: '0.0.0.0', port: 5432, process: 'nc' },
      { protocol: 'tcp', address: '127.0.0.1', port: 6379, process: 'nc' },
    ]);
  });

  it('reads a Rocky Linux server', () => {
    const facts = parseReport(fixture('rocky-9.txt'), scannedAt);
    expect(facts).toMatchObject({
      os: { id: 'rocky', versionId: '9.3' },
      packageManager: 'rpm',
      // dnf had no cache, so it couldn't say.
      securityUpdates: null,
      ssh: { installed: false },
    });
    expect(facts.packages.map((pkg) => pkg.name)).not.toContain('gpg-pubkey');
  });

  it('refuses anything that is not a report', () => {
    expect(() => parseReport('{"os":"linux"}', scannedAt)).toThrow('not a report');
  });

  it('reads addresses in time that grows with the report, not its square', () => {
    // A regular expression took seconds on this word, and blocked every other request meanwhile.
    const started = performance.now();
    const facts = parseReport(report({ addresses: `${':'.repeat(100_000)}x 10.0.0.5` }), scannedAt);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(facts.addresses).toEqual(['10.0.0.5']);
  });

  it('reads security updates from dnf', () => {
    const facts = parseReport(
      report({
        rpm: 'openssl-libs\t3.0.7-24.el9',
        'dnf-security':
          'RLSA-2024:2447 Moderate/Sec.  openssl-libs-1:3.0.7-27.el9.x86_64\nRLSA-2024:3501 Important/Sec. kernel-5.14.0-427.18.1.el9_4.x86_64\nisolator:exit 0',
      }),
      scannedAt,
    );
    expect(facts.securityUpdates).toEqual(['openssl-libs', 'kernel']);
  });

  it('knows a restart is waiting when a newer kernel is installed', () => {
    const facts = parseReport(
      report({
        reboot:
          'running 6.1.0-9-amd64\ninstalled 6.1.0-9-amd64\ninstalled 6.1.0-21-amd64\ninstalled 0-rescue-abc',
      }),
      scannedAt,
    );
    expect(facts.reboot).toEqual({
      required: true,
      detail: 'It runs kernel 6.1.0-9-amd64, but 6.1.0-21-amd64 is installed.',
    });
    expect(compareVersions('6.1.0-21-amd64', '6.1.0-9-amd64')).toBeGreaterThan(0);
  });

  it('finds a firewall in nftables, iptables or ufw', () => {
    const nft =
      'table inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter; policy drop;\n\t}\n}';
    const facts = (sections: Record<string, string>) =>
      parseReport(report({ user: '0', ...sections }), scannedAt).firewall?.active;
    expect(facts({ nftables: nft })).toBe(true);
    expect(facts({ iptables: '-P INPUT ACCEPT\n-A INPUT -p tcp --dport 23 -j REJECT' })).toBe(true);
    expect(facts({ firewall: 'ufw Status: active' })).toBe(true);
    // Docker's own chains don't filter what reaches the server.
    expect(facts({ nftables: 'table ip filter {\n\tchain DOCKER {\n\t\tdrop\n\t}\n}' })).toBe(
      false,
    );
    // Without root, missing rules prove nothing.
    expect(parseReport(report({ user: '1000' }), scannedAt).firewall).toBeNull();
  });
});

describe('the checks', () => {
  it('judge the Ubuntu server', () => {
    expect(results(fixture('ubuntu-22.04.txt'))).toEqual({
      'os-supported': 'passed',
      'security-updates': 'failed',
      'automatic-updates': 'passed',
      'restart-pending': 'not_run',
      'ssh-root-login': 'failed',
      'ssh-password-login': 'failed',
      'host-firewall': 'failed',
      'exposed-databases': 'failed',
      'plaintext-services': 'passed',
      'time-sync': 'not_run',
    });
  });

  it('say what they found', () => {
    const found = runChecks(parseReport(fixture('ubuntu-22.04.txt'), scannedAt), scannedAt);
    expect(found.get('exposed-databases')?.detail).toBe(
      'PostgreSQL on 0.0.0.0:5432 listens for other machines.',
    );
    expect(found.get('ssh-root-login')?.detail).toBe(
      'PermitRootLogin is without-password: root can still sign in with a key.',
    );
    expect(found.get('security-updates')?.detail).toBe(
      '3 packages have a security update waiting: libapt-pkg6.0, apt and libpcre2-8-0.',
    );
  });

  it('fail a release past the end of its security updates', () => {
    const debian11 = report({
      'os-release': 'ID=debian\nVERSION_ID="11"\nPRETTY_NAME="Debian GNU/Linux 11 (bullseye)"',
    });
    expect(results(debian11)['os-supported']).toBe('failed');
    expect(results(debian11, new Date('2026-01-01'))['os-supported']).toBe('passed');
    const unknown = report({ 'os-release': 'ID=gentoo\nPRETTY_NAME="Gentoo Linux"' });
    expect(results(unknown)['os-supported']).toBe('not_run');
  });

  it('don’t trust package lists that are weeks old', () => {
    const stale = report({
      dpkg: 'ii \tbash\t5.2',
      'apt-upgrades': '',
      'apt-lists': String(Math.floor(scannedAt.getTime() / 1000) - 30 * 86400),
    });
    expect(results(stale)['security-updates']).toBe('not_run');
  });

  it('each have their own ID and name controls by reference only', () => {
    expect(new Set(CHECKS.map((check) => check.id)).size).toBe(CHECKS.length);
    for (const check of CHECKS) {
      for (const ref of check.controls) expect(ref).toMatch(/^A\.[5-8]\.\d+$/);
    }
  });
});

const { db, client } = createDb(testDatabaseUrl());
const trail = new AuditTrailService(db);
const assets = new AssetsService(db, trail);
const service = new ServerScansService(db);

afterAll(() => client.end());

async function organization() {
  const [org] = await db.insert(organizations).values({ name: 'Test' }).returning();
  const [user] = await db
    .insert(users)
    .values({ name: 'Owner', email: `${randomUUID()}@example.com` })
    .returning();
  const [member] = await db
    .insert(members)
    .values({ organizationId: org.id, userId: user.id })
    .returning();
  const owner: CurrentMember = {
    id: member.id,
    organizationId: org.id,
    organizationName: 'Test',
    name: 'Owner',
    email: user.email,
    role: member.role,
  };
  return { id: org.id, owner };
}

function server(ownerId: string): AssetInput {
  return {
    name: 'web-01',
    type: 'hardware',
    status: 'operational',
    classification: 'confidential',
    ownerId,
    technicalOwnerId: null,
    location: 'Falkenstein',
    address: '10.0.0.5',
    validation: 'validated',
    source: '',
    notes: '',
  };
}

describe('receiving scans', () => {
  it('records the scan and a finding per check', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    expect(token).toMatch(/^isc_[\w-]{32}$/);

    const answer = await service.receive(token, fixture('ubuntu-22.04.txt'), scannedAt);
    expect(answer).toBe(
      'Isolator took the scan of “web-01”: 5 of 10 checks failed, 2 couldn’t run.',
    );

    const scan = await service.forAsset(org.id, id);
    expect(scan.lastScan).toMatchObject({
      os: { name: 'Ubuntu 22.04.5 LTS' },
      hostname: '64ae93bc9ee3',
    });
    expect(scan.checks).toHaveLength(10);
    expect(scan.checks[0]).toMatchObject({ status: 'failed', severity: 'high' });
    expect(scan.checks.at(-1)).toMatchObject({ status: 'passed' });

    // The register judges a scan's age by the clock, so read it an hour after the scan.
    vi.setSystemTime(new Date(scannedAt.getTime() + 3_600_000));
    const [listed] = await assets.list(org.id).finally(() => vi.useRealTimers());
    expect(listed.server).toMatchObject({ os: 'Ubuntu 22.04.5 LTS', failing: 5, notRun: 2 });
    expect(listed.attention).toEqual(['5 checks fail', '2 checks couldn’t run']);
    expect((await assets.get(org.id, id)).history[0].action).toBe('asset.scan_set_up');
  });

  it('keeps when a check started failing, and keeps the full report of the latest scan only', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    const firstAt = new Date('2026-11-05T20:00:00Z');
    const nextAt = new Date('2026-11-06T20:00:00Z');
    await service.receive(token, fixture('ubuntu-22.04.txt'), firstAt);
    const fixed = fixture('ubuntu-22.04.txt').replace(
      'passwordauthentication yes',
      'passwordauthentication no',
    );
    await service.receive(token, fixed, nextAt);

    const { checks, scanCount } = await service.forAsset(org.id, id);
    expect(scanCount).toBe(2);
    const byId = new Map(checks.map((check) => [check.checkId, check]));
    expect(byId.get('ssh-root-login')).toMatchObject({ status: 'failed', failingSince: firstAt });
    expect(byId.get('ssh-password-login')).toMatchObject({
      status: 'passed',
      failingSince: null,
      changedAt: nextAt,
    });

    const kept = await db
      .select({ receivedAt: scans.receivedAt, facts: scans.facts })
      .from(scans)
      .where(and(eq(scans.organizationId, org.id), eq(scans.assetId, id)))
      .orderBy(scans.receivedAt);
    expect(kept.map((scan) => scan.facts !== null)).toEqual([false, true]);
  });

  it('refuses an unknown or replaced token', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token: old } = await service.setUp(org.owner, id);
    const { token } = await service.setUp(org.owner, id);
    await expect(service.receive(old, fixture('rocky-9.txt'))).rejects.toThrow(
      'doesn’t know this token',
    );
    await expect(service.receive(undefined, fixture('rocky-9.txt'))).rejects.toThrow(
      'doesn’t know',
    );
    await expect(service.receive(token, fixture('rocky-9.txt'))).resolves.toContain('web-01');
    expect((await assets.get(org.id, id)).history[0].action).toBe('asset.scan_token_renewed');
  });

  it('stops when scans are stopped or the asset is retired', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    await service.stop(org.owner, id);
    await expect(service.receive(token, fixture('rocky-9.txt'))).rejects.toThrow('doesn’t know');
    await expect(service.stop(org.owner, id)).rejects.toThrow('isn’t being scanned');

    const { token: again } = await service.setUp(org.owner, id);
    await assets.retire(org.owner, id, 'Decommissioned');
    await expect(service.receive(again, fixture('rocky-9.txt'))).rejects.toThrow('doesn’t know');
    await expect(service.setUp(org.owner, id)).rejects.toThrow('Reinstate');
  });

  it('shows an asset’s scans to its own Organization only', async () => {
    const org = await organization();
    const other = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    await expect(service.forAsset(other.id, id)).rejects.toThrow('does not exist');
    await expect(service.setUp(other.owner, id)).rejects.toThrow('does not exist');
  });
});

describe('what an asset needs', () => {
  const asset = { ownerId: null, classification: null };

  it('names unknowns and what its scans found', () => {
    const now = new Date('2026-11-10T00:00:00Z');
    expect(assetAttention(asset, undefined, now)).toEqual([
      'No business owner',
      'Classification unknown',
    ]);
    const scanned = {
      scanningSince: '2026-11-01T00:00:00Z',
      lastScanAt: '2026-11-05T00:00:00Z',
      os: null,
      failing: 1,
      notRun: 0,
    };
    expect(
      assetAttention({ ...asset, ownerId: 'x', classification: 'internal' }, scanned, now),
    ).toEqual(['1 check fails', 'No scan since 2026-11-05']);
    expect(assetAttention(asset, { ...scanned, lastScanAt: null, failing: 0 }, now)[0]).toBe(
      'No scan received yet',
    );
    // A check that couldn't run never counts as passing.
    expect(
      assetAttention(
        { ...asset, ownerId: 'x', classification: 'internal' },
        { ...scanned, lastScanAt: '2026-11-09T00:00:00Z', failing: 0, notRun: 1 },
        now,
      ),
    ).toEqual(['1 check couldn’t run']);
  });

  it('takes an IP address or a hostname as its address', () => {
    const valid = (address: string) =>
      assetInput.safeParse({ ...server(randomUUID()), address }).success;
    for (const address of ['', '10.0.0.5', '2001:db8::1', 'web-01', 'web-01.example.com']) {
      expect(valid(address)).toBe(true);
    }
    for (const address of ['not a host', 'https://web-01.example.com', '10.0.0.5:22']) {
      expect(valid(address)).toBe(false);
    }
  });
});

describe('the agent checking in', () => {
  it('asks for a scan when there is none today, or a Member asked for one', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    const hoursLater = (hours: number) => new Date(Date.now() + hours * 3600_000);

    expect(await service.checkIn(token, { version: '0.1.0' })).toEqual({
      asset: 'web-01',
      scanDue: true,
      checkInSeconds: 60,
    });
    await service.receive(token, fixture('rocky-9.txt'));
    expect((await service.checkIn(token, {}, hoursLater(2))).scanDue).toBe(false);
    expect((await service.checkIn(token, {}, hoursLater(25))).scanDue).toBe(true);

    // Asked for after the latest scan.
    await service.requestScan(org.owner, id);
    expect((await service.checkIn(token, {}, hoursLater(2))).scanDue).toBe(true);
  });

  it('asks for a scan right away after a new token', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token: first } = await service.setUp(org.owner, id);
    await service.receive(first, fixture('rocky-9.txt'));
    const { token } = await service.setUp(org.owner, id);
    expect((await service.checkIn(token, {})).scanDue).toBe(true);
  });

  it('shows which agent checked in, and when', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    expect((await service.forAsset(org.id, id)).agent).toBeNull();

    await service.checkIn(token, { version: '0.1.0' });
    expect((await service.forAsset(org.id, id)).agent).toMatchObject({
      version: '0.1.0',
      online: true,
    });

    // A new token starts afresh, until its agent checks in.
    await service.setUp(org.owner, id);
    expect((await service.forAsset(org.id, id)).agent).toBeNull();
    await expect(service.checkIn(token, {})).rejects.toThrow('doesn’t know this token');
  });

  it('ignores a version that isn’t one', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    const { token } = await service.setUp(org.owner, id);
    await service.checkIn(token, { version: '<script>' });
    expect((await service.forAsset(org.id, id)).agent).toBeNull();
  });

  it('can’t be asked for a scan before the scan is set up', async () => {
    const org = await organization();
    const { id } = await assets.create(org.owner, server(org.owner.id));
    await expect(service.requestScan(org.owner, id)).rejects.toThrow('Set up the scan first');
  });
});

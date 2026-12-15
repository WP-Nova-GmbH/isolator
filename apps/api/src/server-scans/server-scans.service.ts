import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { recordEvent } from '../audit/audit-trail';
import { DB, type Database } from '../db/db.module';
import { assets, findings, scans, scanTokens } from '../db/schema';
import type { CurrentMember } from '../members/current-member';
import { CHECKS, checksById, runChecks, type CheckResult, type FindingStatus } from './checks';
import { parseReport, type ServerFacts } from './report';

/** What the asset register shows of a server. */
export interface ServerSummary {
  /** When its current token was made. Null once scans were stopped. */
  scanningSince: string | null;
  lastScanAt: string | null;
  os: string | null;
  failing: number;
  notRun: number;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** How often the agent checks in, and how often Isolator asks a server for a scan. */
export const CHECK_IN_SECONDS = 60;
const SCAN_EVERY_MS = 24 * 60 * 60 * 1000;
/** Seen this recently, the agent counts as running. */
export const AGENT_ONLINE_MS = 5 * 60 * 1000;

const agentVersion = (body: unknown) => {
  const version = (body as { version?: unknown } | null)?.version;
  return typeof version === 'string' && /^[\w.+-]{1,40}$/.test(version) ? version : null;
};

export const severityOrder = { high: 0, medium: 1, low: 2 };
export const statusOrder: Record<FindingStatus, number> = { failed: 0, not_run: 1, passed: 2 };

const SERVER_CHECK_IDS = CHECKS.map((check) => check.id);

/** An asset's server scans, apart from scans of its repository. */
const serverScansOf = (organizationId: string, assetId: string) =>
  and(
    eq(scans.organizationId, organizationId),
    eq(scans.assetId, assetId),
    eq(scans.source, 'server'),
  );

/**
 * Keeps one Finding per asset and check up to date with a new scan's results. A check that keeps
 * failing keeps the date it started failing, even when it couldn't run in between. Call it in
 * the transaction that records the scan.
 */
export async function saveFindings(
  tx: Pick<Database, 'select' | 'insert'>,
  organizationId: string,
  assetId: string,
  scanId: string,
  results: Map<string, CheckResult>,
  at: Date,
) {
  const previous = new Map(
    (
      await tx
        .select()
        .from(findings)
        .where(and(eq(findings.organizationId, organizationId), eq(findings.assetId, assetId)))
    ).map((finding) => [finding.checkId, finding]),
  );
  for (const [checkId, result] of results) {
    const before = previous.get(checkId);
    const changed = !before || before.status !== result.status;
    const values = {
      status: result.status,
      detail: result.detail,
      // A check that couldn't run doesn't show the problem is fixed, so it keeps the date.
      failingSince:
        result.status === 'passed'
          ? null
          : result.status === 'failed'
            ? (before?.failingSince ?? at)
            : (before?.failingSince ?? null),
      changedAt: changed ? at : before.changedAt,
      scanId,
    };
    await tx
      .insert(findings)
      .values({ organizationId, assetId, checkId, ...values })
      .onConflictDoUpdate({
        target: [findings.organizationId, findings.assetId, findings.checkId],
        set: values,
      });
  }
}

/**
 * The scan summary of every asset that has one, or of one asset. An asset that was never set up
 * for scans has no entry.
 */
export async function serverSummaries(db: Database, organizationId: string, assetId?: string) {
  const [tokens, latest, counts] = await Promise.all([
    db
      .select({ assetId: scanTokens.assetId, createdAt: scanTokens.createdAt })
      .from(scanTokens)
      .where(
        and(
          eq(scanTokens.organizationId, organizationId),
          assetId ? eq(scanTokens.assetId, assetId) : undefined,
        ),
      ),
    db
      .selectDistinctOn([scans.assetId], {
        assetId: scans.assetId,
        receivedAt: scans.receivedAt,
        os: scans.os,
      })
      .from(scans)
      .where(
        and(
          eq(scans.organizationId, organizationId),
          eq(scans.source, 'server'),
          assetId ? eq(scans.assetId, assetId) : undefined,
        ),
      )
      .orderBy(scans.assetId, desc(scans.receivedAt)),
    db
      .select({ assetId: findings.assetId, status: findings.status, count: count() })
      .from(findings)
      .where(
        and(
          eq(findings.organizationId, organizationId),
          inArray(findings.checkId, SERVER_CHECK_IDS),
          assetId ? eq(findings.assetId, assetId) : undefined,
        ),
      )
      .groupBy(findings.assetId, findings.status),
  ]);
  const summaries = new Map<string, ServerSummary>();
  const summary = (id: string) => {
    let entry = summaries.get(id);
    if (!entry) {
      entry = { scanningSince: null, lastScanAt: null, os: null, failing: 0, notRun: 0 };
      summaries.set(id, entry);
    }
    return entry;
  };
  for (const token of tokens) summary(token.assetId).scanningSince = token.createdAt.toISOString();
  for (const scan of latest) {
    const entry = summary(scan.assetId);
    entry.lastScanAt = scan.receivedAt.toISOString();
    entry.os = scan.os;
  }
  for (const row of counts) {
    if (row.status === 'failed') summary(row.assetId).failing = row.count;
    if (row.status === 'not_run') summary(row.assetId).notRun = row.count;
  }
  return summaries;
}

/** Stops an asset's scans, in the transaction that retires or deletes it. */
export function removeScanToken(
  tx: Pick<Database, 'delete'>,
  organizationId: string,
  assetId: string,
) {
  return tx
    .delete(scanTokens)
    .where(and(eq(scanTokens.organizationId, organizationId), eq(scanTokens.assetId, assetId)));
}

@Injectable()
export class ServerScansService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Makes the token a server sends its scans with. It is shown once: Isolator keeps only its hash,
   * and a new one replaces the old.
   */
  async setUp(member: CurrentMember, assetId: string) {
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    if (asset.retiredAt) throw new ConflictException('Reinstate this asset to scan it.');
    const token = `isc_${randomBytes(24).toString('base64url')}`;
    const [existing] = await this.db
      .select({ assetId: scanTokens.assetId })
      .from(scanTokens)
      .where(and(eq(scanTokens.organizationId, organizationId), eq(scanTokens.assetId, assetId)));
    await this.db.transaction(async (tx) => {
      // A new token starts afresh: the old one's agent can no longer check in.
      const values = {
        tokenHash: hash(token),
        createdBy: member.id,
        createdAt: new Date(),
        agentVersion: null,
        lastSeenAt: null,
        scanRequestedAt: null,
      };
      await tx
        .insert(scanTokens)
        .values({ organizationId, assetId, ...values })
        .onConflictDoUpdate({
          target: [scanTokens.organizationId, scanTokens.assetId],
          set: values,
        });
      await recordEvent(tx, member, {
        action: existing ? 'asset.scan_token_renewed' : 'asset.scan_set_up',
        recordType: 'asset',
        recordId: assetId,
        recordLabel: asset.name,
      });
    });
    return { token };
  }

  /** The server's token stops working. Its scans and findings stay on record. */
  async stop(member: CurrentMember, assetId: string) {
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    await this.db.transaction(async (tx) => {
      const removed = await removeScanToken(tx, organizationId, assetId).returning();
      if (removed.length === 0) throw new ConflictException('This asset isn’t being scanned.');
      await recordEvent(tx, member, {
        action: 'asset.scan_stopped',
        recordType: 'asset',
        recordId: assetId,
        recordLabel: asset.name,
      });
    });
  }

  /**
   * The asset a server's token belongs to. The token is how a server signs in, so this is the one
   * lookup not scoped by an Organization: the token's row says which Organization and asset it is
   * for.
   */
  private async byToken(token: string | undefined) {
    const refused = new UnauthorizedException(
      'Isolator doesn’t know this token. Set up the scan again on the asset’s page in Isolator.',
    );
    if (!token) throw refused;
    const [row] = await this.db
      .select({
        organizationId: scanTokens.organizationId,
        asset: assets,
        tokenCreatedAt: scanTokens.createdAt,
        scanRequestedAt: scanTokens.scanRequestedAt,
      })
      .from(scanTokens)
      .innerJoin(
        assets,
        and(
          eq(assets.organizationId, scanTokens.organizationId),
          eq(assets.id, scanTokens.assetId),
        ),
      )
      .where(and(eq(scanTokens.tokenHash, hash(token)), isNull(assets.deletedAt)));
    if (!row) throw refused;
    if (row.asset.retiredAt) {
      throw new ConflictException(
        `“${row.asset.name}” is retired in Isolator, so it takes no scans.`,
      );
    }
    return row;
  }

  /** Notes that the server is running, and which agent version it runs, if any. */
  private seen(
    tx: Pick<Database, 'update'>,
    organizationId: string,
    assetId: string,
    at: Date,
    version?: string | null,
  ) {
    return tx
      .update(scanTokens)
      .set({ lastSeenAt: at, ...(version !== undefined && { agentVersion: version }) })
      .where(and(eq(scanTokens.organizationId, organizationId), eq(scanTokens.assetId, assetId)));
  }

  /**
   * The agent checks in once a minute. Isolator notes it, and says whether a scan is due: none
   * in the last day, none since the token was made, or a Member asked for one since the last.
   */
  async checkIn(token: string | undefined, body: unknown, now = new Date()) {
    const { organizationId, asset, tokenCreatedAt, scanRequestedAt } = await this.byToken(token);
    const [latest] = await this.db
      .select({ receivedAt: scans.receivedAt })
      .from(scans)
      .where(serverScansOf(organizationId, asset.id))
      .orderBy(desc(scans.receivedAt))
      .limit(1);
    const lastScanAt = latest?.receivedAt;
    const scanDue =
      !lastScanAt ||
      now.getTime() - lastScanAt.getTime() >= SCAN_EVERY_MS ||
      tokenCreatedAt > lastScanAt ||
      (scanRequestedAt !== null && scanRequestedAt > lastScanAt);
    await this.seen(this.db, organizationId, asset.id, now, agentVersion(body));
    return { asset: asset.name, scanDue, checkInSeconds: CHECK_IN_SECONDS };
  }

  /** Asks the agent for a scan at its next check-in, within a minute. */
  async requestScan(member: CurrentMember, assetId: string) {
    const { organizationId } = member;
    const asset = await this.asset(organizationId, assetId);
    if (asset.retiredAt) throw new ConflictException('Reinstate this asset to scan it.');
    const requestedAt = new Date();
    const updated = await this.db
      .update(scanTokens)
      .set({ scanRequestedAt: requestedAt })
      .where(and(eq(scanTokens.organizationId, organizationId), eq(scanTokens.assetId, assetId)))
      .returning();
    if (updated.length === 0) throw new ConflictException('Set up the scan first.');
    return { requestedAt };
  }

  /** Takes a scan a server sent. Returns a line for the script or the agent to print. */
  async receive(token: string | undefined, report: string, receivedAt = new Date()) {
    const { organizationId, asset } = await this.byToken(token);
    const facts = parseReport(report, receivedAt);
    const results = runChecks(facts, receivedAt);

    await this.db.transaction(async (tx) => {
      await this.seen(tx, organizationId, asset.id, receivedAt);
      // Only the latest scan keeps everything the server reported.
      await tx
        .update(scans)
        .set({ facts: null })
        .where(and(serverScansOf(organizationId, asset.id), isNotNull(scans.facts)));
      const [scan] = await tx
        .insert(scans)
        .values({
          organizationId,
          assetId: asset.id,
          source: 'server',
          receivedAt,
          os: facts.os?.name ?? null,
          packageCount: facts.packages.length,
          facts,
          results: Object.fromEntries([...results].map(([id, result]) => [id, result.status])),
        })
        .returning({ id: scans.id });
      await saveFindings(tx, organizationId, asset.id, scan.id, results, receivedAt);
    });

    const statuses = [...results.values()].map((result) => result.status);
    const failing = statuses.filter((status) => status === 'failed').length;
    const notRun = statuses.filter((status) => status === 'not_run').length;
    return [
      `Isolator took the scan of “${asset.name}”: ${failing} of ${statuses.length} checks failed`,
      notRun > 0 ? `, ${notRun} couldn’t run.` : '.',
    ].join('');
  }

  /** What an asset's page shows: its latest scan as reported, and every check's latest result. */
  async forAsset(organizationId: string, assetId: string) {
    await this.asset(organizationId, assetId);
    const [summary, [latest], rows, history, [connection]] = await Promise.all([
      serverSummaries(this.db, organizationId, assetId),
      this.db
        .select({ receivedAt: scans.receivedAt, facts: scans.facts })
        .from(scans)
        .where(serverScansOf(organizationId, assetId))
        .orderBy(desc(scans.receivedAt))
        .limit(1),
      this.db
        .select()
        .from(findings)
        .where(and(eq(findings.organizationId, organizationId), eq(findings.assetId, assetId))),
      this.db
        .select({ count: count() })
        .from(scans)
        .where(serverScansOf(organizationId, assetId)),
      this.db
        .select({
          agentVersion: scanTokens.agentVersion,
          lastSeenAt: scanTokens.lastSeenAt,
          scanRequestedAt: scanTokens.scanRequestedAt,
        })
        .from(scanTokens)
        .where(and(eq(scanTokens.organizationId, organizationId), eq(scanTokens.assetId, assetId))),
    ]);
    const server = summary.get(assetId);
    const checks = rows
      .flatMap((finding) => {
        const check = checksById.get(finding.checkId);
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
          CHECKS.indexOf(checksById.get(a.checkId)!) - CHECKS.indexOf(checksById.get(b.checkId)!),
      );
    return {
      scanningSince: server?.scanningSince ?? null,
      // Null while scans come from the script, which doesn't check in.
      agent: connection?.agentVersion
        ? {
            version: connection.agentVersion,
            lastSeenAt: connection.lastSeenAt,
            online:
              connection.lastSeenAt !== null &&
              Date.now() - connection.lastSeenAt.getTime() < AGENT_ONLINE_MS,
          }
        : null,
      scanRequestedAt: connection?.scanRequestedAt ?? null,
      scanCount: history[0].count,
      lastScan: latest?.facts
        ? { receivedAt: latest.receivedAt, ...(latest.facts as ServerFacts) }
        : null,
      checks,
    };
  }

  private async asset(organizationId: string, id: string) {
    const [asset] = await this.db
      .select({ name: assets.name, retiredAt: assets.retiredAt })
      .from(assets)
      .where(
        and(eq(assets.organizationId, organizationId), eq(assets.id, id), isNull(assets.deletedAt)),
      );
    if (!asset) throw new NotFoundException('This asset does not exist.');
    return asset;
  }
}

import type { DocumentKind } from '@isolator/document-kinds';
import { riskBand } from '@/components/risk-score';
import type { Asset, AssetType } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import type { Member, Role } from '@/lib/members';
import type { Nonconformity } from '@/lib/nonconformities';
import {
  currentScore,
  type ApiTask,
  type Risk,
  type RiskAssessmentList,
  type RiskCriteria,
} from '@/lib/risks';
import type { EvidenceItem, SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';
import type {
  DraftDocument,
  DraftMember,
  DraftRecords,
  DraftRisk,
  DraftScan,
  DraftSupplier,
  DraftTask,
  DraftTaskState,
} from './types';

const ASSET_TYPES: readonly AssetType[] = ['information', 'software', 'hardware', 'service', 'people', 'site'];

/** What the drafts/:kind loader fetched: only the registers the kind needs. */
export interface LoadedRecords {
  assets?: Asset[];
  suppliers?: Supplier[];
  soa?: SoaEntry[];
  risks?: Risk[];
  riskCriteria?: RiskCriteria;
  riskAssessments?: RiskAssessmentList;
  nonconformities?: Nonconformity[];
  incidents?: Incident[];
  documents?: IsmsDocument[];
  tasks?: ApiTask[];
  evidence?: EvidenceItem[];
  /** Every Supplier, active or ended, for the reviews held. */
  reviewedSuppliers?: Supplier[];
}

/** From the app loader, which every page already has. */
export interface AppRecords {
  organizationName: string;
  members: readonly Pick<Member, 'id' | 'name' | 'role'>[];
}

/** Records with nothing in them: a new Organization, or what a template didn't ask for. */
export function emptyRecords(organizationName = ''): DraftRecords {
  return {
    organizationName,
    members: [],
    assets: [],
    suppliers: [],
    soa: [],
    risks: [],
    riskCriteria: null,
    nonconformities: [],
    incidents: [],
    nextRiskAssessment: null,
    riskAssessments: [],
    documents: [],
    tasks: [],
    evidence: [],
    supplierReviews: [],
    scans: [],
  };
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Earliest first, and undated last, such as proposed Tasks nobody has agreed a date for. */
function byDueDate(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

/** The day of a timestamp, as the rest of Isolator shows it. */
const dayOf = (timestamp: string | null) => timestamp?.slice(0, 10) ?? null;

const TASK_STATES: Record<ApiTask['state'], DraftTaskState> = {
  Proposed: 'proposed',
  Open: 'open',
  // Overdue is open past the due date, which a draft decides against its own today.
  Overdue: 'open',
  Done: 'done',
  Cancelled: 'cancelled',
};

function shapeTask(task: ApiTask): DraftTask {
  return {
    title: task.title,
    ownerId: task.ownerId,
    dueOn: task.dueOn,
    state: TASK_STATES[task.state],
    doneOn: dayOf(task.doneAt),
    belongsTo: task.belongsTo && { kind: task.belongsTo.kind, ref: task.belongsTo.ref },
  };
}

function scanOf(
  asset: string,
  source: DraftScan['source'],
  { failing, notRun, lastScanAt }: { failing: number; notRun: number; lastScanAt: string | null },
): DraftScan {
  return { asset, source, failing, notRun, lastScanOn: dayOf(lastScanAt) };
}

/** The servers and repositories whose scans still run, on assets in use. */
function scansOf(assets: readonly Asset[]): DraftScan[] {
  return assets
    .filter((asset) => asset.retiredAt === null)
    .flatMap((asset): DraftScan[] => [
      ...(asset.server?.scanningSince ? [scanOf(asset.name, 'server', asset.server)] : []),
      ...(asset.repository?.linkedSince ? [scanOf(asset.name, 'repository', asset.repository)] : []),
    ])
    .sort((a, b) => byText(a.asset, b.asset) || byText(a.source, b.source));
}

function shapeRisk(risk: Risk, threshold: number | null): DraftRisk {
  const score = risk.likelihood * risk.impact;
  const residualScore =
    risk.residualLikelihood !== null && risk.residualImpact !== null
      ? risk.residualLikelihood * risk.residualImpact
      : null;
  const current = currentScore(risk);
  return {
    ref: risk.ref,
    title: risk.title,
    ownerId: risk.ownerId,
    score,
    band: riskBand(score),
    residualScore,
    residualBand: residualScore === null ? null : riskBand(residualScore),
    treatment: risk.treatment,
    aboveThreshold: threshold !== null && current.likelihood * current.impact > threshold,
    confirmed: risk.confirmation !== null,
  };
}

/**
 * The records as a draft sees them: active only, plain values, and sorted, so the same records
 * always give the same text whatever order the API sent them in.
 */
export function shapeRecords(loaded: LoadedRecords, app: AppRecords): DraftRecords {
  return {
    organizationName: app.organizationName.trim(),
    members: app.members
      .map(({ id, name, role }) => ({ id, name, role }))
      .sort((a, b) => byText(a.name, b.name)),
    assets: (loaded.assets ?? [])
      .filter((asset) => asset.retiredAt === null)
      .map(({ name, type, location, address, ownerId, technicalOwnerId }) => ({
        name,
        type,
        location,
        address,
        ownerId,
        technicalOwnerId,
      }))
      .sort((a, b) => byText(a.name, b.name)),
    suppliers: (loaded.suppliers ?? [])
      .filter((supplier) => supplier.endedAt === null)
      .map(({ ref, name, provides, criticality, handlesPersonalData, ownerId, nextReviewOn }) => ({
        ref,
        name,
        provides,
        criticality,
        handlesPersonalData,
        ownerId,
        nextReviewOn,
      }))
      .sort((a, b) => byText(a.name, b.name)),
    soa: (loaded.soa ?? [])
      .map(({ ref, applicable, status, ownerId }) => ({ ref, applicable, status, ownerId }))
      .sort((a, b) => byText(a.ref, b.ref)),
    risks: (loaded.risks ?? [])
      .filter((risk) => risk.closedAt === null)
      .map((risk) => shapeRisk(risk, loaded.riskCriteria?.acceptanceThreshold ?? null))
      .sort((a, b) => byText(a.ref, b.ref)),
    riskCriteria: loaded.riskCriteria
      ? {
          acceptanceThreshold: loaded.riskCriteria.acceptanceThreshold,
          likelihoodLevels: [...loaded.riskCriteria.likelihoodLevels],
          impactLevels: [...loaded.riskCriteria.impactLevels],
          saved: loaded.riskCriteria.saved,
        }
      : null,
    nonconformities: (loaded.nonconformities ?? [])
      .map(({ ref, title, ownerId, foundIn, foundOn, closedAt }) => ({
        ref,
        title,
        ownerId,
        open: closedAt === null,
        foundIn,
        foundOn,
        closedOn: dayOf(closedAt),
      }))
      .sort((a, b) => byText(a.ref, b.ref)),
    incidents: (loaded.incidents ?? [])
      .map(({ ref, title, ownerId, occurredOn, closedAt }) => ({
        ref,
        title,
        ownerId,
        open: closedAt === null,
        occurredOn,
        closedOn: dayOf(closedAt),
      }))
      .sort((a, b) => byText(a.ref, b.ref)),
    nextRiskAssessment: loaded.riskAssessments?.nextDue ?? null,
    riskAssessments: (loaded.riskAssessments?.assessments ?? [])
      .map(({ title, date, completed, risks, aboveThreshold }) => ({
        title,
        date,
        completed,
        risks,
        aboveThreshold,
      }))
      .sort((a, b) => a.date.localeCompare(b.date) || byText(a.title, b.title)),
    documents: (loaded.documents ?? [])
      .filter((document) => document.withdrawnAt === null)
      .map(({ title, kind, ownerId, version, versionInForce, lastConfirmedAt, datedOn }) => ({
        title,
        kind,
        ownerId,
        inForce: versionInForce !== null,
        versionInForce,
        confirmedOn: versionInForce !== null ? dayOf(lastConfirmedAt) : null,
        // The list dates the latest version, which may be a newer draft than the one in force.
        datedOn: versionInForce === null || version === versionInForce ? datedOn : null,
      }))
      .sort((a, b) => byText(a.title, b.title)),
    tasks: (loaded.tasks ?? [])
      .map(shapeTask)
      .sort((a, b) => byDueDate(a.dueOn, b.dueOn) || byText(a.title, b.title)),
    evidence: (loaded.evidence ?? [])
      .map(({ ref, title, expiresOn }) => ({ ref, title, expiresOn }))
      .sort((a, b) => byText(a.ref, b.ref) || byText(a.title, b.title)),
    supplierReviews: (loaded.reviewedSuppliers ?? [])
      .flatMap((supplier) =>
        supplier.reviews.map(({ reviewedOn, outcome }) => ({
          supplierRef: supplier.ref,
          supplier: supplier.name,
          reviewedOn,
          outcome,
        })),
      )
      .sort((a, b) => a.reviewedOn.localeCompare(b.reviewedOn) || byText(a.supplier, b.supplier)),
    scans: scansOf(loaded.assets ?? []),
  };
}

/** The distinct asset locations, sorted: where the Organization keeps what the ISMS protects. */
export function sitesOf(records: DraftRecords): string[] {
  const locations = records.assets.map((asset) => asset.location.trim()).filter(Boolean);
  return [...new Set(locations)].sort(byText);
}

/** How many assets of each type there are, in the order of the types. */
export function assetCountsOf(records: DraftRecords): { type: AssetType; count: number }[] {
  return ASSET_TYPES.map((type) => ({
    type,
    count: records.assets.filter((asset) => asset.type === type).length,
  })).filter(({ count }) => count > 0);
}

export function criticalSuppliersOf(records: DraftRecords): DraftSupplier[] {
  return records.suppliers.filter((supplier) => supplier.criticality === 'high');
}

export function personalDataSuppliersOf(records: DraftRecords): DraftSupplier[] {
  return records.suppliers.filter((supplier) => supplier.handlesPersonalData === true);
}

/**
 * The Document of a kind a draft can refer to by its title: the one in force, or else the first
 * by title. Withdrawn Documents were left out when the records were shaped.
 */
export function documentOf(records: DraftRecords, kind: DocumentKind): DraftDocument | undefined {
  const ofKind = records.documents.filter((document) => document.kind === kind);
  return ofKind.find((document) => document.inForce) ?? ofKind[0];
}

const ROLES: readonly Role[] = ['administrator', 'editor', 'reviewer', 'auditor'];

/** The Members of each Role that has any, in the order of the Roles. */
export function membersByRole(records: DraftRecords): { role: Role; members: DraftMember[] }[] {
  return ROLES.map((role) => ({
    role,
    members: records.members.filter((member) => member.role === role),
  })).filter(({ members }) => members.length > 0);
}

/**
 * What one Member owns. Risks, controls, Incidents and Nonconformities by ref, the rest by name.
 * Closed Incidents and Nonconformities are left out.
 */
export interface Ownership {
  member: DraftMember;
  risks: string[];
  /** As business owner. */
  assets: string[];
  /** As technical owner. */
  technicalAssets: string[];
  controls: string[];
  suppliers: string[];
  incidents: string[];
  nonconformities: string[];
  documents: string[];
}

/** What each Member owns, for the Members who own anything, in the order of the Members. */
export function ownershipOf(records: DraftRecords): Ownership[] {
  return records.members
    .map((member) => ({
      member,
      risks: records.risks.filter((risk) => risk.ownerId === member.id).map((risk) => risk.ref),
      assets: records.assets.filter((asset) => asset.ownerId === member.id).map((asset) => asset.name),
      technicalAssets: records.assets
        .filter((asset) => asset.technicalOwnerId === member.id)
        .map((asset) => asset.name),
      controls: records.soa.filter((entry) => entry.ownerId === member.id).map((entry) => entry.ref),
      suppliers: records.suppliers
        .filter((supplier) => supplier.ownerId === member.id)
        .map((supplier) => supplier.name),
      incidents: records.incidents
        .filter((incident) => incident.open && incident.ownerId === member.id)
        .map((incident) => incident.ref),
      nonconformities: records.nonconformities
        .filter((nonconformity) => nonconformity.open && nonconformity.ownerId === member.id)
        .map((nonconformity) => nonconformity.ref),
      documents: records.documents
        .filter((document) => document.ownerId === member.id)
        .map((document) => document.title),
    }))
    .filter(({ member: _member, ...owned }) => Object.values(owned).some((items) => items.length > 0));
}

/** The kinds of record a Member can own, in the order drafts name them. */
export const OWNED_KINDS = ['risks', 'assets', 'controls', 'suppliers', 'incidents', 'nonconformities', 'documents'] as const;
export type OwnedKind = (typeof OWNED_KINDS)[number];

/** The kinds a Member owns something of, as business or technical owner of an asset alike. */
export function ownedKinds(owned: Ownership): OwnedKind[] {
  return OWNED_KINDS.filter((kind) =>
    kind === 'assets' ? owned.assets.length + owned.technicalAssets.length > 0 : owned[kind].length > 0,
  );
}

/** Assets without a business owner and Suppliers without an owner, by name. */
export function unownedOf(records: DraftRecords): { assets: string[]; suppliers: string[] } {
  return {
    assets: records.assets.filter((asset) => asset.ownerId === null).map((asset) => asset.name),
    suppliers: records.suppliers
      .filter((supplier) => supplier.ownerId === null)
      .map((supplier) => supplier.name),
  };
}

/** The information security policy in force: its title, version and when it was confirmed. */
export function policyInForce(
  records: DraftRecords,
): { title: string; version: number; confirmedOn: string | null } | undefined {
  const policy = records.documents.find(
    (document) => document.kind === 'information_security_policy' && document.versionInForce !== null,
  );
  return policy
    ? { title: policy.title, version: policy.versionInForce!, confirmedOn: policy.confirmedOn }
    : undefined;
}

/** The Tasks of one record, such as a Nonconformity's corrective actions. */
export function tasksFor(
  records: DraftRecords,
  kind: NonNullable<DraftTask['belongsTo']>['kind'],
  ref: string,
): DraftTask[] {
  return records.tasks.filter((task) => task.belongsTo?.kind === kind && task.belongsTo.ref === ref);
}

/**
 * The Documents of a kind, newest first, with the date each goes by: the one its latest version
 * carries, or else the day its version in force was confirmed. Undated ones come last.
 */
export function documentsByDate(
  records: DraftRecords,
  kind: DocumentKind,
): (DraftDocument & { date: string | null })[] {
  return records.documents
    .filter((document) => document.kind === kind)
    .map((document) => ({ ...document, date: document.datedOn ?? document.confirmedOn }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

/**
 * The Nonconformities found in an audit: "where it was found" mentions one. "Audit" is the same
 * word in English and German. A guess from free text, so it only prefills what the Member edits.
 */
export function auditFindingsOf(records: DraftRecords) {
  return records.nonconformities.filter((nonconformity) => /audit/i.test(nonconformity.foundIn));
}

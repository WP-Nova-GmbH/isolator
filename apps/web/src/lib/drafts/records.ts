import type { DocumentKind } from '@isolator/document-kinds';
import { riskBand } from '@/components/risk-score';
import type { Asset, AssetType } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import type { Member, Role } from '@/lib/members';
import type { Nonconformity } from '@/lib/nonconformities';
import {
  currentScore,
  type Risk,
  type RiskAssessmentList,
  type RiskCriteria,
} from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';
import type {
  DraftDocument,
  DraftMember,
  DraftRecords,
  DraftRisk,
  DraftSupplier,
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
    documents: [],
  };
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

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
      .map(({ ref, name, provides, criticality, handlesPersonalData, ownerId }) => ({
        ref,
        name,
        provides,
        criticality,
        handlesPersonalData,
        ownerId,
      }))
      .sort((a, b) => byText(a.name, b.name)),
    soa: (loaded.soa ?? [])
      .map(({ ref, applicable, ownerId }) => ({ ref, applicable, ownerId }))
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
      .map(({ ref, title, ownerId, closedAt }) => ({ ref, title, ownerId, open: closedAt === null }))
      .sort((a, b) => byText(a.ref, b.ref)),
    incidents: (loaded.incidents ?? [])
      .map(({ ref, title, ownerId, closedAt }) => ({ ref, title, ownerId, open: closedAt === null }))
      .sort((a, b) => byText(a.ref, b.ref)),
    nextRiskAssessment: loaded.riskAssessments?.nextDue ?? null,
    documents: (loaded.documents ?? [])
      .filter((document) => document.withdrawnAt === null)
      .map(({ title, kind, ownerId, versionInForce, lastConfirmedAt }) => ({
        title,
        kind,
        ownerId,
        inForce: versionInForce !== null,
        versionInForce,
        confirmedOn: versionInForce !== null && lastConfirmedAt ? lastConfirmedAt.slice(0, 10) : null,
      }))
      .sort((a, b) => byText(a.title, b.title)),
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

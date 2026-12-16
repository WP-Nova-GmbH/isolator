import type { Asset, AssetType } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Member } from '@/lib/members';
import type { RiskAssessmentList } from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';
import type { DraftRecords, DraftSupplier } from './types';

const ASSET_TYPES: readonly AssetType[] = ['information', 'software', 'hardware', 'service', 'people', 'site'];

/** What the drafts/:kind loader fetched: only the registers the kind needs. */
export interface LoadedRecords {
  assets?: Asset[];
  suppliers?: Supplier[];
  soa?: SoaEntry[];
  riskAssessments?: RiskAssessmentList;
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
    nextRiskAssessment: null,
    documents: [],
  };
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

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
      .map(({ name, type, location, address }) => ({ name, type, location, address }))
      .sort((a, b) => byText(a.name, b.name)),
    suppliers: (loaded.suppliers ?? [])
      .filter((supplier) => supplier.endedAt === null)
      .map(({ ref, name, provides, criticality, handlesPersonalData }) => ({
        ref,
        name,
        provides,
        criticality,
        handlesPersonalData,
      }))
      .sort((a, b) => byText(a.name, b.name)),
    soa: (loaded.soa ?? [])
      .map(({ ref, applicable }) => ({ ref, applicable }))
      .sort((a, b) => byText(a.ref, b.ref)),
    nextRiskAssessment: loaded.riskAssessments?.nextDue ?? null,
    documents: (loaded.documents ?? [])
      .filter((document) => document.withdrawnAt === null)
      .map(({ title, kind, versionInForce }) => ({ title, kind, inForce: versionInForce !== null }))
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

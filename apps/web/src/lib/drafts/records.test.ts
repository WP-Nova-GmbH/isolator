import { describe, expect, it } from 'vitest';
import type { Asset } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';
import {
  assetCountsOf,
  criticalSuppliersOf,
  emptyRecords,
  personalDataSuppliersOf,
  shapeRecords,
  sitesOf,
} from './records';

const app = {
  organizationName: ' Acme GmbH ',
  members: [
    { id: 'm2', name: 'Ben Krause', role: 'editor' as const },
    { id: 'm1', name: 'Anna Weber', role: 'administrator' as const },
  ],
};

function asset(name: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id: name, name, type: 'software', status: 'operational', classification: null, ownerId: null,
    ownerName: null, technicalOwnerId: null, technicalOwnerName: null, location: '', address: '',
    validation: 'validated', source: '', notes: '', retiredAt: null, retiredReason: null,
    suppliers: [], risks: 0, server: null, repository: null, attention: [], ...overrides,
  };
}

function supplier(ref: string, name: string, overrides: Partial<Supplier> = {}): Supplier {
  return {
    ref, name, provides: '', ownerId: null, ownerName: null, criticality: null,
    handlesPersonalData: null, contact: '', contractTerm: null, contractEnds: null, exitPlan: '',
    nextReviewOn: '2027-01-01', endedAt: null, endedReason: null, assetCount: 0, state: 'Reviewed',
    attention: [], ...overrides,
  };
}

function soaEntry(ref: string, applicable: boolean): SoaEntry {
  return {
    ref, title: ref, theme: 'organizational', own: false, applicable, status: 'implemented',
    justification: '', ownerId: null, ownerName: null, everConfirmed: false, confirmation: null,
    evidenceCount: 0, expiredEvidence: 0,
  };
}

function document(title: string, overrides: Partial<IsmsDocument> = {}): IsmsDocument {
  return {
    id: title, title, kind: 'scope', ownerId: 'm1', ownerName: 'Anna Weber', version: 1,
    versionInForce: null, datedOn: null, lastConfirmedAt: null, withdrawnAt: null,
    withdrawnReason: null, state: 'Draft', ...overrides,
  };
}

describe('shaping records for a draft', () => {
  const records = shapeRecords(
    {
      assets: [
        asset('Web shop', { location: 'AWS eu-central-1' }),
        asset('Laptops', { type: 'hardware', location: 'Berlin office' }),
        asset('Old server', { location: 'Basement', retiredAt: '2026-01-01' }),
        asset('CRM', { location: 'Berlin office ' }),
      ],
      suppliers: [
        supplier('S-02', 'Personio', { handlesPersonalData: true }),
        supplier('S-01', 'AWS', { criticality: 'high' }),
        supplier('S-03', 'Old host', { endedAt: '2025-06-30' }),
      ],
      soa: [
        soaEntry('A.5.10', true),
        soaEntry('A.5.2', false),
      ],
      riskAssessments: { assessments: [], nextDue: '2027-03-01' },
      documents: [
        document('Scope of the ISMS', { versionInForce: 1 }),
        document('Old policy', { kind: 'information_security_policy', withdrawnAt: '2026-01-01' }),
      ],
    },
    app,
  );

  it('keeps only active records, sorted', () => {
    expect(records.assets.map((entry) => entry.name)).toEqual(['CRM', 'Laptops', 'Web shop']);
    expect(records.suppliers.map((entry) => entry.name)).toEqual(['AWS', 'Personio']);
    expect(records.documents).toEqual([{ title: 'Scope of the ISMS', kind: 'scope', inForce: true }]);
    expect(records.soa.map((entry) => entry.ref)).toEqual(['A.5.2', 'A.5.10']);
  });

  it('takes the Organization and its Members from the app, sorted by name', () => {
    expect(records.organizationName).toBe('Acme GmbH');
    expect(records.members.map((member) => member.name)).toEqual(['Anna Weber', 'Ben Krause']);
  });

  it('derives distinct sites, asset counts, critical and personal-data Suppliers', () => {
    expect(sitesOf(records)).toEqual(['AWS eu-central-1', 'Berlin office']);
    expect(assetCountsOf(records)).toEqual([
      { type: 'software', count: 2 },
      { type: 'hardware', count: 1 },
    ]);
    expect(criticalSuppliersOf(records).map((entry) => entry.name)).toEqual(['AWS']);
    expect(personalDataSuppliersOf(records).map((entry) => entry.name)).toEqual(['Personio']);
    expect(records.nextRiskAssessment).toBe('2027-03-01');
  });

  it('gives empty records, not errors, when nothing was loaded', () => {
    expect(shapeRecords({}, { organizationName: '', members: [] })).toEqual(emptyRecords());
    expect(sitesOf(emptyRecords())).toEqual([]);
    expect(assetCountsOf(emptyRecords())).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import type { Asset } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import type { Nonconformity } from '@/lib/nonconformities';
import type { Risk, RiskCriteria } from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';
import type { Supplier } from '@/lib/suppliers';
import {
  assetCountsOf,
  criticalSuppliersOf,
  documentOf,
  emptyRecords,
  membersByRole,
  ownershipOf,
  personalDataSuppliersOf,
  policyInForce,
  shapeRecords,
  sitesOf,
  unownedOf,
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

function risk(ref: string, likelihood: number, impact: number, overrides: Partial<Risk> = {}): Risk {
  return {
    ref, title: ref, ownerId: 'm1', ownerName: 'Anna Weber', likelihood, impact,
    residualLikelihood: null, residualImpact: null, treatment: null, reviewOn: '2027-06-01',
    closedAt: null, closedReason: null, confirmation: null, ...overrides,
  };
}

const criteria = (acceptanceThreshold: number): RiskCriteria => ({
  acceptanceThreshold,
  likelihoodLevels: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'],
  impactLevels: ['Negligible', 'Minor', 'Moderate', 'Major', 'Severe'],
  saved: true,
});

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
    expect(records.documents).toEqual([
      { title: 'Scope of the ISMS', kind: 'scope', ownerId: 'm1', inForce: true, versionInForce: 1, confirmedOn: null },
    ]);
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

describe('risks in a draft', () => {
  it('bands each score with riskBand(), at every limit', () => {
    const scores = [
      ['R-01', 2, 2],
      ['R-02', 1, 5],
      ['R-03', 3, 3],
      ['R-04', 2, 5],
      ['R-05', 4, 4],
      ['R-06', 4, 5],
    ] as const;
    const { risks } = shapeRecords(
      { risks: scores.map(([ref, likelihood, impact]) => risk(ref, likelihood, impact)), riskCriteria: criteria(8) },
      app,
    );
    expect(risks.map(({ score, band }) => [score, band])).toEqual([
      [4, 'low'],
      [5, 'medium'],
      [9, 'medium'],
      [10, 'high'],
      [16, 'high'],
      [20, 'critical'],
    ]);
  });

  it('counts a risk above the threshold by its rating after treatment, and not at the threshold', () => {
    const { risks } = shapeRecords(
      {
        risks: [
          risk('R-01', 3, 3),
          risk('R-02', 2, 5),
          risk('R-03', 4, 4, { treatment: 'mitigate', residualLikelihood: 3, residualImpact: 2 }),
        ],
        riskCriteria: criteria(9),
      },
      app,
    );
    expect(risks.map(({ ref, aboveThreshold }) => [ref, aboveThreshold])).toEqual([
      ['R-01', false],
      ['R-02', true],
      ['R-03', false],
    ]);
    expect(risks[2]).toMatchObject({ residualScore: 6, residualBand: 'medium', treatment: 'mitigate' });
  });

  it('keeps open risks only, sorted by ref, with whether they are confirmed', () => {
    const { risks } = shapeRecords(
      {
        risks: [
          risk('R-10', 1, 1, { confirmation: { by: 'Anna Weber', at: '2026-11-01' } }),
          risk('R-2', 1, 1),
          risk('R-03', 1, 1, { closedAt: '2026-10-01' }),
        ],
        riskCriteria: criteria(8),
      },
      app,
    );
    expect(risks.map(({ ref, confirmed }) => [ref, confirmed])).toEqual([
      ['R-2', false],
      ['R-10', true],
    ]);
  });

  it('copies the risk criteria, or has none when they weren’t loaded', () => {
    expect(shapeRecords({ riskCriteria: criteria(12) }, app).riskCriteria).toEqual(criteria(12));
    expect(shapeRecords({}, app).riskCriteria).toBeNull();
  });
});

describe('owners in a draft', () => {
  const records = shapeRecords(
    {
      risks: [risk('R-01', 2, 2, { ownerId: 'm2' })],
      riskCriteria: criteria(8),
      assets: [
        asset('CRM', { ownerId: 'm1', technicalOwnerId: 'm2' }),
        asset('Laptops', { technicalOwnerId: 'm2' }),
      ],
      soa: [{ ...soaEntry('A.5.1', true), ownerId: 'm1' }],
      suppliers: [supplier('S-01', 'AWS', { ownerId: 'm2' }), supplier('S-02', 'Lexware')],
    },
    { ...app, members: [...app.members, { id: 'm3', name: 'Clara Vogel', role: 'reviewer' }] },
  );

  it('gathers what each Member owns, leaving out Members who own nothing', () => {
    expect(ownershipOf(records)).toEqual([
      {
        member: { id: 'm1', name: 'Anna Weber', role: 'administrator' },
        risks: [],
        assets: ['CRM'],
        technicalAssets: [],
        controls: ['A.5.1'],
        suppliers: [],
        incidents: [],
        nonconformities: [],
        documents: [],
      },
      {
        member: { id: 'm2', name: 'Ben Krause', role: 'editor' },
        risks: ['R-01'],
        assets: [],
        technicalAssets: ['CRM', 'Laptops'],
        controls: [],
        suppliers: ['AWS'],
        incidents: [],
        nonconformities: [],
        documents: [],
      },
    ]);
  });

  it('names the assets and Suppliers nobody owns', () => {
    expect(unownedOf(records)).toEqual({ assets: ['Laptops'], suppliers: ['Lexware'] });
  });

  it('groups the Members by Role, in the order of the Roles', () => {
    expect(membersByRole(records).map(({ role, members }) => [role, members.map((m) => m.name)])).toEqual([
      ['administrator', ['Anna Weber']],
      ['editor', ['Ben Krause']],
      ['reviewer', ['Clara Vogel']],
    ]);
  });
});

describe('a Document of a kind', () => {
  it('is the one in force, or else the first by title, and never a withdrawn one', () => {
    const records = shapeRecords(
      {
        documents: [
          document('B policy', { kind: 'information_security_policy' }),
          document('A policy', { kind: 'information_security_policy', withdrawnAt: '2026-01-01', versionInForce: 1 }),
          document('C policy', { kind: 'information_security_policy', versionInForce: 2 }),
          document('Scope'),
        ],
      },
      app,
    );
    expect(documentOf(records, 'information_security_policy')?.title).toBe('C policy');
    const withoutInForce = { ...records, documents: records.documents.filter((d) => d.title !== 'C policy') };
    expect(documentOf(withoutInForce, 'information_security_policy')?.title).toBe('B policy');
    expect(documentOf(records, 'objectives')).toBeUndefined();
  });
});

describe('Incidents and Nonconformities in a draft', () => {
  const nonconformity = (ref: string, closedAt: string | null): Nonconformity => ({
    ref, title: `Finding ${ref}`, foundIn: 'Internal audit 2026', foundOn: '2026-10-01', ownerId: 'm1',
    ownerName: 'Anna Weber', openTasks: 0, closedAt, closedBy: null, closedReason: null, state: 'Open',
  });

  const incident = (ref: string, closedAt: string | null, ownerId = 'm2'): Incident => ({
    ref, title: `Incident ${ref}`, occurredOn: '2026-09-01', ownerId, ownerName: '', risk: null,
    closedAt, closedBy: null, closedReason: null, state: 'Investigating',
  });

  it('keeps open and closed ones, sorted by ref, and says which are open', () => {
    const { nonconformities, incidents } = shapeRecords(
      {
        nonconformities: [nonconformity('NC-010', null), nonconformity('NC-002', '2026-11-01')],
        incidents: [incident('INC-003', null), incident('INC-001', '2026-10-01')],
      },
      app,
    );
    expect(nonconformities).toEqual([
      { ref: 'NC-002', title: 'Finding NC-002', ownerId: 'm1', open: false },
      { ref: 'NC-010', title: 'Finding NC-010', ownerId: 'm1', open: true },
    ]);
    expect(incidents.map(({ ref, open }) => [ref, open])).toEqual([
      ['INC-001', false],
      ['INC-003', true],
    ]);
  });

  it('counts open Incidents and Nonconformities, and Documents, as owned', () => {
    const records = shapeRecords(
      {
        nonconformities: [nonconformity('NC-001', null), nonconformity('NC-002', '2026-11-01')],
        incidents: [incident('INC-001', null), incident('INC-002', '2026-10-01')],
        documents: [document('Policy', { kind: 'information_security_policy', ownerId: 'm2' })],
      },
      app,
    );
    expect(ownershipOf(records)).toEqual([
      expect.objectContaining({ member: expect.objectContaining({ id: 'm1' }), nonconformities: ['NC-001'] }),
      expect.objectContaining({
        member: expect.objectContaining({ id: 'm2' }),
        incidents: ['INC-001'],
        documents: ['Policy'],
      }),
    ]);
  });
});

describe('the policy in force', () => {
  const policy = (overrides: Partial<IsmsDocument>) =>
    document('Information security policy', { kind: 'information_security_policy', ...overrides });

  it('is the policy with a confirmed version, with that version and the day it was confirmed', () => {
    const records = shapeRecords(
      { documents: [policy({ version: 3, versionInForce: 2, lastConfirmedAt: '2026-10-05T09:30:00.000Z' })] },
      app,
    );
    expect(policyInForce(records)).toEqual({
      title: 'Information security policy',
      version: 2,
      confirmedOn: '2026-10-05',
    });
  });

  it('is missing while the policy is only a draft, or withdrawn', () => {
    expect(policyInForce(shapeRecords({ documents: [policy({})] }, app))).toBeUndefined();
    expect(
      policyInForce(
        shapeRecords({ documents: [policy({ versionInForce: 1, lastConfirmedAt: '2026-01-01T00:00:00Z', withdrawnAt: '2026-06-01' })] }, app),
      ),
    ).toBeUndefined();
  });
});

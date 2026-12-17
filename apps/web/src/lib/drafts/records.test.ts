import { describe, expect, it } from 'vitest';
import type { Asset } from '@/lib/assets';
import type { IsmsDocument } from '@/lib/documents';
import type { Incident } from '@/lib/incidents';
import type { Nonconformity } from '@/lib/nonconformities';
import type { ApiTask, Risk, RiskCriteria } from '@/lib/risks';
import type { EvidenceItem, SoaEntry } from '@/lib/soa';
import type { Supplier, SupplierReviewOutcome } from '@/lib/suppliers';
import {
  assetCountsOf,
  auditFindingsOf,
  criticalSuppliersOf,
  documentOf,
  documentsByDate,
  membersByRole,
  neededRecords,
  ownedKinds,
  ownershipOf,
  personalDataSuppliersOf,
  shapeRecords,
  sitesOf,
  unownedOf,
} from './records';
import { emptyRecords, records as fixture } from './kinds/fixture';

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
    attention: [], reviews: [], ...overrides,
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
        asset('Web shop', { location: 'AWS eu-central-1', address: '10.0.0.4' }),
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
    // A server's address, an IP address or hostname, never reaches a draft.
    expect(records.assets[2]).toEqual({
      name: 'Web shop', type: 'software', location: 'AWS eu-central-1', ownerId: null, technicalOwnerId: null,
    });
    expect(records.suppliers.map((entry) => entry.name)).toEqual(['AWS', 'Personio']);
    expect(records.documents).toEqual([
      { title: 'Scope of the ISMS', kind: 'scope', ownerId: 'm1', versionInForce: 1, confirmedOn: null, datedOn: null },
    ]);
    expect(records.soa).toEqual([
      { ref: 'A.5.2', applicable: false, status: 'implemented', ownerId: null },
      { ref: 'A.5.10', applicable: true, status: 'implemented', ownerId: null },
    ]);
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
    expect(shapeRecords({}, { organizationName: '', members: [] })).toEqual({
      organizationName: '', members: [], assets: [], suppliers: [], soa: [], risks: [], riskCriteria: null,
      nonconformities: [], incidents: [], nextRiskAssessment: null, riskAssessments: [], documents: [], tasks: [],
      evidence: [], supplierReviews: [], scans: [],
    });
    expect(sitesOf(emptyRecords())).toEqual([]);
    expect(assetCountsOf(emptyRecords())).toEqual([]);
  });
});

describe('risks in a draft', () => {
  it('bands each rating with riskBand(), at every limit', () => {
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
    // Likelihood × impact: 4, 5, 9, 10, 16 and 20.
    expect(risks.map(({ band }) => band)).toEqual(['low', 'medium', 'medium', 'high', 'high', 'critical']);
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
    expect(risks[2]).toMatchObject({ band: 'high', residualBand: 'medium', treatment: 'mitigate' });
    expect(risks[0].residualBand).toBeNull();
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
      {
        ref: 'NC-002', title: 'Finding NC-002', ownerId: 'm1', open: false,
        foundIn: 'Internal audit 2026', foundOn: '2026-10-01', closedOn: '2026-11-01',
      },
      {
        ref: 'NC-010', title: 'Finding NC-010', ownerId: 'm1', open: true,
        foundIn: 'Internal audit 2026', foundOn: '2026-10-01', closedOn: null,
      },
    ]);
    expect(incidents.map(({ ref, open, occurredOn, closedOn }) => [ref, open, occurredOn, closedOn])).toEqual([
      ['INC-001', false, '2026-09-01', '2026-10-01'],
      ['INC-003', true, '2026-09-01', null],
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

  it('names assets among what a Member owns, as technical owner only too', () => {
    const records = shapeRecords({ assets: [asset('Laptops', { technicalOwnerId: 'm2' })] }, app);
    expect(ownershipOf(records).map(ownedKinds)).toEqual([['assets']]);
  });
});

describe('Tasks in a draft', () => {
  const task = (
    title: string,
    state: ApiTask['state'],
    belongsTo: ApiTask['belongsTo'],
    overrides: Partial<ApiTask> = {},
  ): ApiTask => ({
    id: title, title, ownerId: 'm1', ownerName: 'Anna Weber', dueOn: '2027-01-31', state,
    doneAt: null, cancelledReason: null, belongsTo, ...overrides,
  });
  const onNc = (ref: string) => ({ kind: 'nonconformity' as const, ref, title: ref });

  const records = shapeRecords(
    {
      tasks: [
        task('Test the restore', 'Done', onNc('NC-001'), { doneAt: '2026-11-30T09:30:00.000Z' }),
        task('Write a backup plan', 'Overdue', onNc('NC-001'), { dueOn: '2026-12-01' }),
        task('Encrypt laptops', 'Open', { kind: 'risk', ref: 'R-02', title: 'Laptop theft' }),
        task('Sign the DPA', 'Proposed', null, { ownerId: null, dueOn: null }),
        task('Buy a safe', 'Cancelled', onNc('NC-002')),
      ],
    },
    app,
  );

  it('says whether each is proposed, open, done or cancelled, and the day it was done', () => {
    expect(records.tasks).toEqual([
      { title: 'Write a backup plan', ownerId: 'm1', dueOn: '2026-12-01', state: 'open', doneOn: null, belongsTo: { kind: 'nonconformity', ref: 'NC-001' } },
      { title: 'Buy a safe', ownerId: 'm1', dueOn: '2027-01-31', state: 'cancelled', doneOn: null, belongsTo: { kind: 'nonconformity', ref: 'NC-002' } },
      { title: 'Encrypt laptops', ownerId: 'm1', dueOn: '2027-01-31', state: 'open', doneOn: null, belongsTo: { kind: 'risk', ref: 'R-02' } },
      { title: 'Test the restore', ownerId: 'm1', dueOn: '2027-01-31', state: 'done', doneOn: '2026-11-30', belongsTo: { kind: 'nonconformity', ref: 'NC-001' } },
      { title: 'Sign the DPA', ownerId: null, dueOn: null, state: 'proposed', doneOn: null, belongsTo: null },
    ]);
  });
});

describe('Supplier reviews in a draft', () => {
  const review = (reviewedOn: string, outcome: SupplierReviewOutcome) => ({ reviewedOn, outcome });

  it('gathers the reviews of every Supplier, ended ones too, by date', () => {
    const records = shapeRecords(
      {
        suppliers: [
          supplier('S-02', 'Personio', { reviews: [review('2026-06-01', 'no_concerns')] }),
          supplier('S-01', 'AWS', { reviews: [review('2026-09-15', 'concerns'), review('2025-09-10', 'no_concerns')] }),
          supplier('S-03', 'Old host', { endedAt: '2026-03-01', reviews: [review('2026-02-01', 'stop_using')] }),
        ],
      },
      app,
    );
    expect(records.supplierReviews).toEqual([
      { supplier: 'AWS', reviewedOn: '2025-09-10', outcome: 'no_concerns' },
      { supplier: 'Old host', reviewedOn: '2026-02-01', outcome: 'stop_using' },
      { supplier: 'Personio', reviewedOn: '2026-06-01', outcome: 'no_concerns' },
      { supplier: 'AWS', reviewedOn: '2026-09-15', outcome: 'concerns' },
    ]);
    expect(records.suppliers.map((supplier) => supplier.name)).toEqual(['AWS', 'Personio']);
  });
});

describe('the records a kind needs', () => {
  it('keep only what its needs load: no reviews with the Suppliers, no scans with the assets', () => {
    // What Scope gets, and the chat sends to Claude: the Suppliers' requests bring their reviews too.
    const scope = neededRecords(fixture, ['assets', 'suppliers']);
    expect(scope.organizationName).toBe(fixture.organizationName);
    expect(scope.members).toEqual(fixture.members);
    expect(scope.assets).toEqual(fixture.assets);
    expect(scope.suppliers).toEqual(fixture.suppliers);
    expect(fixture.supplierReviews.length).toBeGreaterThan(0);
    expect(fixture.scans.length).toBeGreaterThan(0);
    expect(scope).toMatchObject({ supplierReviews: [], scans: [], evidence: [], risks: [], riskCriteria: null });
  });

  it('bring the Suppliers with their reviews, and the scans when asked', () => {
    const report = neededRecords(fixture, ['supplierReviews', 'scans']);
    expect(report.supplierReviews).toEqual(fixture.supplierReviews);
    expect(report.suppliers).toEqual(fixture.suppliers);
    expect(report.scans).toEqual(fixture.scans);
    expect(report.assets).toEqual([]);
  });
});

describe('Evidence, scans and Risk assessments in a draft', () => {
  const evidence = (ref: string, title: string, expiresOn: string | null): EvidenceItem => ({
    id: title, ref, controlTitle: ref, title, kind: 'File', location: null, upload: null,
    document: null, datedOn: null, expiresOn, addedBy: 'Anna Weber', state: 'Current',
  });
  const scanned = { lastScanAt: '2026-12-15T08:00:00Z', notRun: 0 };

  const records = shapeRecords(
    {
      evidence: [evidence('A.8.13', 'Backup report', '2026-11-30'), evidence('A.5.31', 'Legal register', null)],
      assets: [
        asset('Web shop', { server: { ...scanned, scanningSince: '2026-01-01T00:00:00Z', os: 'Debian', failing: 2 } }),
        asset('Backend', {
          repository: { fullName: 'acme/backend', linkedSince: '2026-02-01T00:00:00Z', lastScanAt: null, failing: 0, notRun: 0 },
        }),
        asset('Mail server', { server: { scanningSince: '2026-01-01T00:00:00Z', lastScanAt: '2026-12-01T23:30:00Z', os: null, failing: 0, notRun: 4 } }),
        asset('Old server', { server: { ...scanned, scanningSince: null, os: null, failing: 5 } }),
        asset('Retired box', { retiredAt: '2026-05-01', server: { ...scanned, scanningSince: '2026-01-01T00:00:00Z', os: null, failing: 1 } }),
      ],
      riskAssessments: {
        assessments: [
          { id: 'b', title: 'Risk assessment 2026', date: '2026-12-01', completed: false, risks: 3, aboveThreshold: 2, completedBy: null },
          { id: 'a', title: 'Risk assessment 2025', date: '2025-11-20', completed: true, risks: 4, aboveThreshold: 1, completedBy: 'Anna Weber' },
        ],
        nextDue: '2026-11-20',
      },
    },
    app,
  );

  it('keeps the Evidence with its control and when it expires', () => {
    expect(records.evidence).toEqual([
      { ref: 'A.5.31', title: 'Legal register', expiresOn: null },
      { ref: 'A.8.13', title: 'Backup report', expiresOn: '2026-11-30' },
    ]);
  });

  it('keeps what the scans of the servers and repositories still scanned found, and when they last ran', () => {
    expect(records.scans).toEqual([
      { asset: 'Backend', source: 'repository', failing: 0, notRun: 0, lastScanOn: null },
      { asset: 'Mail server', source: 'server', failing: 0, notRun: 4, lastScanOn: '2026-12-01' },
      { asset: 'Web shop', source: 'server', failing: 2, notRun: 0, lastScanOn: '2026-12-15' },
    ]);
  });

  it('keeps the Risk assessments, oldest first', () => {
    expect(records.riskAssessments).toEqual([
      { title: 'Risk assessment 2025', date: '2025-11-20', completed: true, aboveThreshold: 1 },
      { title: 'Risk assessment 2026', date: '2026-12-01', completed: false, aboveThreshold: 2 },
    ]);
  });

  it('puts the later of two completed on the same day last, as the API lists the newest first', () => {
    const row = { date: '2026-12-10', completed: true, risks: 5, completedBy: 'Anna Weber' };
    const { riskAssessments } = shapeRecords(
      {
        riskAssessments: {
          assessments: [
            { ...row, id: 'new', title: 'Yearly review', aboveThreshold: 0 },
            { ...row, id: 'old', title: 'Yearly review', aboveThreshold: 3 },
          ],
          nextDue: null,
        },
      },
      { organizationName: '', members: [] },
    );
    expect(riskAssessments.map(({ aboveThreshold }) => aboveThreshold)).toEqual([3, 0]);
  });
});

describe('Documents of a kind by date', () => {
  it('puts the newest first, by the date the version carries or else the day it was confirmed', () => {
    const records = shapeRecords(
      {
        documents: [
          document('Audit report Q1', { kind: 'internal_audit_report', datedOn: '2026-03-20' }),
          document('Audit report Q3', { kind: 'internal_audit_report', versionInForce: 1, lastConfirmedAt: '2026-09-30T10:00:00Z' }),
          document('Audit report, undated', { kind: 'internal_audit_report' }),
          document('Scope of the ISMS', { datedOn: '2026-12-01' }),
        ],
      },
      app,
    );
    expect(documentsByDate(records, 'internal_audit_report').map(({ title, date }) => [title, date])).toEqual([
      ['Audit report Q3', '2026-09-30'],
      ['Audit report Q1', '2026-03-20'],
      ['Audit report, undated', null],
    ]);
  });

  it('dates one with a newer draft by the version in force, never by the draft', () => {
    const records = shapeRecords(
      {
        documents: [
          document('Management review 2025', {
            kind: 'management_review',
            version: 2,
            versionInForce: 1,
            lastConfirmedAt: '2025-11-05T10:00:00Z',
            datedOn: '2026-12-16',
          }),
        ],
      },
      app,
    );
    expect(documentsByDate(records, 'management_review')).toMatchObject([
      { title: 'Management review 2025', datedOn: null, confirmedOn: '2025-11-05', date: '2025-11-05' },
    ]);
  });
});

describe('audit findings', () => {
  it('are the Nonconformities found in an audit, in English or German', () => {
    const records = {
      ...emptyRecords(),
      nonconformities: [
        { ref: 'NC-001', title: 'A', ownerId: 'm1', open: true, foundIn: 'Internal audit 2026', foundOn: '2026-10-01', closedOn: null },
        { ref: 'NC-002', title: 'B', ownerId: 'm1', open: true, foundIn: 'Internes AUDIT Q3', foundOn: '2026-10-01', closedOn: null },
        { ref: 'NC-003', title: 'C', ownerId: 'm1', open: true, foundIn: 'Customer complaint', foundOn: '2026-10-01', closedOn: null },
      ],
    };
    expect(auditFindingsOf(records).map((entry) => entry.ref)).toEqual(['NC-001', 'NC-002']);
  });
});

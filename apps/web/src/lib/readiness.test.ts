import { documentKind, type DocumentKind } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { IsmsDocument } from '@/lib/documents';
import type { Nonconformity } from '@/lib/nonconformities';
import {
  nextStep,
  readinessGroups,
  readinessSummary,
  type ReadinessData,
  type ReadinessItem,
} from '@/lib/readiness';
import type { ApiTask, Risk, RiskAssessmentRow, RiskCriteria } from '@/lib/risks';
import type { SoaEntry } from '@/lib/soa';
// The router's own configuration, so a link to a page that doesn't exist fails here.
import routerSource from '../main.tsx?raw';

let count = 0;

/** A Document of a kind, confirmed or still a draft. */
function document(kind: DocumentKind, confirmed = true): IsmsDocument {
  count += 1;
  return {
    id: `doc-${count}`,
    title: kind,
    kind,
    ownerId: 'member',
    ownerName: 'Anna',
    version: 1,
    versionInForce: confirmed ? 1 : null,
    datedOn: null,
    lastConfirmedAt: confirmed ? '2026-12-01T00:00:00Z' : null,
    withdrawnAt: null,
    withdrawnReason: null,
    state: confirmed ? 'Confirmed' : 'Draft',
  };
}

function risk(ref: string, confirmed = true): Risk {
  return {
    ref,
    title: `Risk ${ref}`,
    ownerId: 'member',
    ownerName: 'Anna',
    reviewOn: '2027-12-01',
    closedAt: null,
    closedReason: null,
    confirmation: confirmed ? { by: 'Anna', at: '2026-12-01T00:00:00Z' } : null,
    likelihood: 3,
    impact: 3,
    residualLikelihood: null,
    residualImpact: null,
    treatment: 'mitigate',
  };
}

function riskTask(ref: string, state: ApiTask['state']): ApiTask {
  return {
    id: `task-${ref}-${state}`,
    title: 'Turn on MFA',
    ownerId: 'member',
    ownerName: 'Anna',
    dueOn: '2027-01-31',
    state,
    doneAt: state === 'Done' ? '2026-12-01T09:00:00.000Z' : null,
    cancelledReason: null,
    belongsTo: { kind: 'risk', ref, title: `Risk ${ref}` },
  };
}

function assessment(completed: boolean): RiskAssessmentRow {
  return {
    id: 'assessment',
    title: 'Risk assessment 2026',
    date: '2026-11-01',
    completed,
    risks: 1,
    aboveThreshold: 0,
    completedBy: completed ? 'Anna' : null,
  };
}

function soaEntry(theme: SoaEntry['theme'], confirmed = true): SoaEntry {
  return {
    ref: `${theme}-1`,
    title: theme,
    theme,
    own: false,
    applicable: true,
    status: 'implemented',
    justification: confirmed ? 'Needed' : '',
    ownerId: null,
    ownerName: null,
    everConfirmed: confirmed,
    confirmation: confirmed ? { by: 'Anna', at: '2026-12-01T00:00:00Z' } : null,
    evidenceCount: 0,
    expiredEvidence: 0,
  };
}

function nonconformity(closed: boolean): Nonconformity {
  return {
    ref: 'NC-01',
    title: 'Backups untested',
    foundIn: 'Internal audit',
    foundOn: '2026-11-01',
    ownerId: 'member',
    ownerName: 'Anna',
    openTasks: 0,
    closedAt: closed ? '2026-12-01T00:00:00Z' : null,
    closedBy: closed ? 'Anna' : null,
    closedReason: closed ? 'Restore tested' : null,
    state: closed ? 'Closed' : 'Open',
  };
}

const empty: ReadinessData = {
  risks: [],
  assessments: [],
  criteria: { saved: false } as RiskCriteria,
  soa: [],
  documents: [],
  nonconformities: [],
  tasks: [],
};

/** Every Document the standard asks for. */
const requiredKinds: DocumentKind[] = [
  'scope',
  'information_security_policy',
  'risk_assessment_methodology',
  'risk_treatment_methodology',
  'objectives',
  'competence',
  'performance_report',
  'internal_audit_report',
  'audit_programme',
  'management_review',
];

/** Every Document the standard prescribes none for, but Isolator keeps. */
const expectedKinds: DocumentKind[] = [
  'organization_context',
  'interested_parties',
  'legal_requirements',
  'process_overview',
  'roles',
  'risks_and_opportunities',
  'change_plan',
  'resource_plan',
  'awareness',
  'communication_plan',
  'document_control',
  'monitoring_plan',
  'improvement_plan',
];

/** An Organization with every record the checklist can check. */
const complete: ReadinessData = {
  risks: [risk('R-01')],
  assessments: [assessment(true)],
  criteria: { saved: true } as RiskCriteria,
  soa: (['organizational', 'people', 'physical', 'technological'] as const).map((theme) =>
    soaEntry(theme),
  ),
  documents: [...requiredKinds, ...expectedKinds].map((kind) => document(kind)),
  nonconformities: [],
  tasks: [riskTask('R-01', 'Done')],
};

function items(data: Partial<ReadinessData> = {}): ReadinessItem[] {
  return readinessGroups({ ...empty, ...data }).flatMap((group) => group.items);
}

function item(id: string, data: Partial<ReadinessData> = {}) {
  const found = items(data).find((entry) => entry.id === id);
  if (!found) throw new Error(`No readiness item ${id}`);
  return found;
}

const state = (id: string, data: Partial<ReadinessData> = {}) => item(id, data).state;
const withDocuments = (...documents: IsmsDocument[]) => ({ documents });

describe('the checklist', () => {
  it('follows clauses 4 to 10, then the four Annex A themes', () => {
    const groups = readinessGroups(empty);
    expect(groups.map((group) => group.title)).toEqual([
      '4 Context of the organization',
      '5 Leadership',
      '6 Planning',
      '7 Support',
      '8 Operation',
      '9 Performance evaluation',
      '10 Improvement',
      'Annex A controls',
    ]);
    for (const group of groups.slice(0, 7)) {
      const clause = group.title.split(' ')[0];
      for (const entry of group.items) expect(entry.ref.split('.')[0]).toBe(clause);
    }
  });

  it('lists each requirement with how far it has to be documented', () => {
    const rows = items().map((entry) => [entry.ref, entry.title, entry.documentation]);
    expect(rows).toEqual([
      ['4.1', 'Organization context', 'expected'],
      ['4.2', 'Interested parties and their requirements', 'expected'],
      ['4.2', 'Legal and regulatory requirements', 'expected'],
      ['4.3', 'ISMS scope', 'required'],
      ['4.4', 'ISMS processes', 'expected'],
      ['5.1', 'Leadership and commitment', 'optional'],
      ['5.2', 'Information security policy', 'required'],
      ['5.3', 'Roles and responsibilities', 'expected'],
      ['6.1.1', 'Risks and opportunities', 'expected'],
      ['6.1.2', 'Risk criteria', 'required'],
      ['6.1.2', 'Risk assessment methodology', 'required'],
      ['6.1.3', 'Risk treatment methodology', 'required'],
      ['6.1.3', 'Risk treatment plan', 'required'],
      ['6.1.3', 'Statement of Applicability', 'required'],
      ['6.2', 'Information security objectives', 'required'],
      ['6.3', 'Planning of changes', 'expected'],
      ['7.1', 'Resources', 'expected'],
      ['7.2', 'Competence records', 'required'],
      ['7.3', 'Awareness', 'expected'],
      ['7.4', 'Communication', 'expected'],
      ['7.5.1', 'ISMS documentation', 'required'],
      ['7.5.2', 'Document creation and updating', 'optional'],
      ['7.5.3', 'Document control', 'expected'],
      ['8.1', 'Operational planning and control', 'conditional'],
      ['8.2', 'Risk assessment results', 'required'],
      ['8.3', 'Risk treatment results', 'required'],
      ['9.1', 'Monitoring and measurement plan', 'expected'],
      ['9.1', 'Performance evaluation results', 'required'],
      ['9.2.2', 'Internal audit report', 'required'],
      ['9.2.2', 'Internal audit programme and implementation', 'required'],
      ['9.3', 'Management review', 'required'],
      ['10.1', 'Continual improvement', 'expected'],
      ['10.2', 'Nonconformities and corrective actions', 'conditional'],
      ['A.5', 'Organizational: 0 of 0 confirmed', null],
      ['A.6', 'People: 0 of 0 confirmed', null],
      ['A.7', 'Physical: 0 of 0 confirmed', null],
      ['A.8', 'Technological: 0 of 0 confirmed', null],
    ]);
  });

  it('gives every item its own id', () => {
    const ids = items().map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only classifies documentation as required, expected, conditional or optional', () => {
    for (const entry of items()) {
      if (entry.ref.startsWith('A.')) expect(entry.documentation).toBeNull();
      else {
        expect(['required', 'expected', 'conditional', 'optional']).toContain(entry.documentation);
      }
    }
  });

  it('names Document kinds from the catalog and links to their filtered list', () => {
    const documentItems = items().filter((entry) => entry.kind);
    expect(documentItems).toHaveLength(23);
    for (const entry of documentItems) {
      expect(documentKind(entry.kind!)?.id).toBe(entry.kind);
      expect(entry.where).toEqual([{ label: 'Documents', to: `/documents?tab=${entry.kind}` }]);
    }
    for (const link of items().flatMap((entry) => entry.where)) {
      const tab = new URL(link.to, 'http://x').searchParams.get('tab');
      if (link.to.startsWith('/documents?')) expect(documentKind(tab!)?.id).toBe(tab);
    }
  });

  it('only links to routes the app has', () => {
    const paths = new Set([...routerSource.matchAll(/path: '([^']+)'/g)].map((match) => match[1]));
    const linked = items().flatMap((entry) => entry.where.map((link) => link.to));
    linked.push(...items(complete).flatMap((entry) => entry.where.map((link) => link.to)));
    expect(paths.size).toBeGreaterThan(20);
    for (const to of linked) expect(paths).toContain(new URL(to, 'http://x').pathname.slice(1));
    expect(paths).toContain(nextStep(complete, items(complete)).to.slice(1));
    expect([...new Set(linked.map((to) => to.split('?')[0]))].sort()).toEqual([
      '/documents',
      '/nonconformities',
      '/risks',
      '/risks/assessments',
      '/risks/criteria',
      '/soa',
      '/tasks',
    ]);
  });

  it('has no destination for leadership and commitment, which only a review settles', () => {
    expect(item('leadership').where).toEqual([]);
    expect(state('leadership', complete)).toBe('Review needed');
  });
});

describe('required documentation', () => {
  it('is Missing without a Document, Drafted with a draft and Done once confirmed', () => {
    expect(state('scope')).toBe('Missing');
    expect(state('scope', withDocuments(document('scope', false)))).toBe('Drafted');
    expect(state('scope', withDocuments(document('scope')))).toBe('Done');
  });

  it('is a gap the certificate depends on', () => {
    const { missing } = readinessSummary(items());
    expect(missing.map((entry) => entry.id)).toContain('information_security_policy');
  });

  it('doesn’t count a withdrawn Document', () => {
    const withdrawn = { ...document('scope'), withdrawnAt: '2026-12-01T00:00:00Z' };
    expect(state('scope', withDocuments(withdrawn))).toBe('Missing');
  });

  it('stays Done while a newer version is drafted', () => {
    const redrafted = { ...document('scope'), version: 2, state: 'Draft' as const };
    expect(state('scope', withDocuments(redrafted))).toBe('Done');
  });
});

describe('clause 5.2', () => {
  const policy = 'information_security_policy';

  it('needs the information security policy', () => {
    expect(state(policy)).toBe('Missing');
    expect(state(policy, withDocuments(document(policy, false)))).toBe('Drafted');
    expect(state(policy, withDocuments(document(policy)))).toBe('Done');
    expect(item(policy).where[0].to).toBe('/documents?tab=information_security_policy');
  });

  it('isn’t met by a generic, password or backup policy', () => {
    const others = [document('policy'), document('password_policy'), document('backup_policy')];
    expect(state(policy, { documents: others })).toBe('Missing');
  });
});

describe('expected documentation', () => {
  it('covers every Document the standard doesn’t ask for: the ISMS is on record in full', () => {
    for (const entry of items().filter((candidate) => candidate.kind)) {
      expect(['required', 'expected']).toContain(entry.documentation);
    }
  });

  it('needs a Document, like required documentation', () => {
    const expected = items().filter((entry) => entry.documentation === 'expected');
    expect(expected).toHaveLength(13);
    for (const entry of expected) expect(entry.state).toBe('Missing');
    const { missing } = readinessSummary(items());
    expect(missing.map((entry) => entry.id)).toContain('organization_context');

    const context = 'organization_context';
    expect(state(context, withDocuments(document(context, false)))).toBe('Drafted');
    expect(state(context, withDocuments(document(context)))).toBe('Done');
  });

  it('isn’t done for document control just because Isolator keeps versions', () => {
    const documents = complete.documents.filter((entry) => entry.kind !== 'document_control');
    expect(state('document_control', { ...complete, documents })).toBe('Missing');
  });
});

describe('optional documentation', () => {
  it('is only for what has no Document of its own, and is left to a review', () => {
    const optional = items(complete).filter((entry) => entry.documentation === 'optional');
    expect(optional.map((entry) => [entry.ref, entry.kind, entry.state])).toEqual([
      ['5.1', null, 'Review needed'],
      ['7.5.2', null, 'Review needed'],
    ]);
  });
});

describe('conditional documentation', () => {
  it('asks for a review of operational control, which the records can’t show', () => {
    expect(state('operational-control')).toBe('Review needed');
    expect(state('operational-control', complete)).toBe('Review needed');
  });

  it('needs no nonconformity to exist', () => {
    expect(state('nonconformities')).toBe('Review needed');
    const unconfirmedAudit = withDocuments(document('internal_audit_report', false));
    expect(state('nonconformities', unconfirmedAudit)).toBe('Review needed');
    // An internal audit looked and found nothing to correct.
    const audited = withDocuments(document('internal_audit_report'));
    expect(state('nonconformities', audited)).toBe('Done');
  });

  it('follows the Nonconformities found', () => {
    expect(state('nonconformities', { nonconformities: [nonconformity(false)] })).toBe('Drafted');
    expect(state('nonconformities', { nonconformities: [nonconformity(true)] })).toBe('Done');
  });

  it('is never Missing while the records can’t show the condition applies', () => {
    for (const entry of items().filter((candidate) => candidate.documentation === 'conditional')) {
      expect(entry.state).not.toBe('Missing');
    }
  });
});

describe('legal and regulatory requirements (4.2)', () => {
  const legal = 'legal_requirements';
  const a531 = (applicable: boolean): SoaEntry => ({
    ...soaEntry('organizational', false),
    ref: 'A.5.31',
    applicable,
  });

  it('are required while the SoA includes A.5.31', () => {
    const applies = { soa: [a531(true)] };
    expect(item(legal, applies).documentation).toBe('required');
    expect(state(legal, applies)).toBe('Missing');
    expect(readinessSummary(items(applies)).missing.map((entry) => entry.id)).toContain(legal);
    expect(state(legal, { ...applies, documents: [document(legal, false)] })).toBe('Drafted');
    expect(state(legal, { ...applies, documents: [document(legal)] })).toBe('Done');
  });

  it('are still expected once the SoA excludes A.5.31, or has no entry for it', () => {
    for (const data of [{ soa: [a531(false)] }, {}]) {
      expect(item(legal, data).documentation).toBe('expected');
      expect(state(legal, data)).toBe('Missing');
      expect(state(legal, { ...data, documents: [document(legal)] })).toBe('Done');
    }
  });

  it('only count the Document of their own kind', () => {
    const applies = { soa: [a531(true)], documents: [document('interested_parties')] };
    expect(state(legal, applies)).toBe('Missing');
  });
});

describe('records kept in their own registers', () => {
  it('aren’t met by a Document of the same name', () => {
    const data = withDocuments(
      document('statement_of_applicability'),
      document('risk_treatment_plan'),
      document('risk_register'),
      document('risk_assessment_results'),
      document('risk_treatment_results'),
      document('corrective_actions'),
    );
    expect(state('statement-of-applicability', data)).toBe('Missing');
    expect(state('risk-treatment-plan', data)).toBe('Missing');
    expect(state('risk-assessment-results', data)).toBe('Missing');
    expect(state('risk-treatment-results', data)).toBe('Missing');
    for (const theme of ['A.5', 'A.6', 'A.7', 'A.8']) {
      expect(items(data).find((entry) => entry.ref === theme)?.state).toBe('Missing');
    }
  });

  it('read risk assessment results from the Risk assessments', () => {
    expect(state('risk-assessment-results')).toBe('Missing');
    expect(state('risk-assessment-results', { assessments: [assessment(false)] })).toBe('Drafted');
    expect(state('risk-assessment-results', { assessments: [assessment(true)] })).toBe('Done');
    expect(item('risk-assessment-results').where[0].to).toBe('/risks/assessments');
  });

  it('tell the treatment plan (6.1.3) from its results (8.3)', () => {
    const unconfirmed = { risks: [risk('R-01', false)] };
    expect(state('risk-treatment-plan', unconfirmed)).toBe('Drafted');
    expect(state('risk-treatment-results', unconfirmed)).toBe('Drafted');

    const working = { risks: [risk('R-01')], tasks: [riskTask('R-01', 'Open')] };
    expect(state('risk-treatment-plan', working)).toBe('Done');
    expect(state('risk-treatment-results', working)).toBe('Drafted');

    for (const finished of ['Done', 'Cancelled'] as const) {
      const data = { risks: [risk('R-01')], tasks: [riskTask('R-01', finished)] };
      expect(state('risk-treatment-results', data)).toBe('Done');
    }
    // A Task on a closed risk no longer holds up the open register.
    const closedRisk = { risks: [risk('R-01')], tasks: [riskTask('R-02', 'Open')] };
    expect(state('risk-treatment-results', closedRisk)).toBe('Done');
  });

  it('take risk criteria from Isolator or the methodology, never asking for both', () => {
    expect(state('risk-criteria')).toBe('Missing');
    expect(state('risk-criteria', { criteria: { saved: true } as RiskCriteria })).toBe('Done');
    const draft = withDocuments(document('risk_assessment_methodology', false));
    expect(state('risk-criteria', draft)).toBe('Drafted');
    // The methodology may define them; a Member checks.
    const methodology = withDocuments(document('risk_assessment_methodology'));
    expect(state('risk-criteria', methodology)).toBe('Review needed');
    // One methodology counts once: as itself, not as the criteria too.
    expect(readinessSummary(items(methodology)).done).toBe(1);
  });
});

describe('Documents that often hold another', () => {
  it('ask for a review instead of a second Document', () => {
    const methodology = withDocuments(document('risk_assessment_methodology'));
    expect(state('risk_treatment_methodology', methodology)).toBe('Review needed');
    expect(state('risk_treatment_methodology', complete)).toBe('Done');

    const report = withDocuments(document('internal_audit_report'));
    expect(state('audit_programme', report)).toBe('Review needed');
    expect(state('audit_programme', withDocuments(document('audit_programme', false)))).toBe(
      'Drafted',
    );
  });
});

describe('ISMS documentation (7.5.1)', () => {
  it('rolls up the Documents the standard asks for', () => {
    expect(state('isms-documentation')).toBe('Missing');
    expect(state('isms-documentation', withDocuments(document('scope')))).toBe('Drafted');
    expect(state('isms-documentation', complete)).toBe('Done');
  });

  it('isn’t met by Documents the standard doesn’t ask for', () => {
    const optional = withDocuments(document('organization_context'), document('backup_policy'));
    expect(state('isms-documentation', optional)).toBe('Missing');
  });
});

describe('Annex A', () => {
  it('keeps the four themes, linked to the SoA with their confirmations', () => {
    const soa = [
      soaEntry('organizational'),
      soaEntry('organizational', false),
      soaEntry('people'),
      soaEntry('own', false),
    ];
    const themes = items({ soa }).filter((entry) => entry.ref.startsWith('A.'));
    expect(themes.map((entry) => [entry.ref, entry.title, entry.where[0].to, entry.state])).toEqual(
      [
        ['A.5', 'Organizational: 1 of 2 confirmed', '/soa?tab=organizational', 'Drafted'],
        ['A.6', 'People: 1 of 1 confirmed', '/soa?tab=people', 'Done'],
        ['A.7', 'Physical: 0 of 0 confirmed', '/soa?tab=physical', 'Missing'],
        ['A.8', 'Technological: 0 of 0 confirmed', '/soa?tab=technological', 'Missing'],
      ],
    );
    // An own control is part of the SoA, not of an Annex A theme.
    expect(state('statement-of-applicability', { soa })).toBe('Drafted');
  });
});

describe('progress', () => {
  it('counts what Isolator can check, with nothing done for a new Organization', () => {
    const summary = readinessSummary(items());
    expect(summary).toMatchObject({ tracked: 33, done: 0, drafted: 0 });
    expect(summary.missing).toHaveLength(33);
    expect(summary.review.map((entry) => entry.ref)).toEqual(['5.1', '7.5.2', '8.1', '10.2']);
  });

  it('reaches every tracked item, while reviews stay to do', () => {
    const summary = readinessSummary(items(complete));
    expect(summary).toMatchObject({ tracked: 34, done: 34, drafted: 0, missing: [] });
    expect(summary.review.map((entry) => entry.ref)).toEqual(['5.1', '7.5.2', '8.1']);
  });

  it('never marks an item to review as done, and adds up', () => {
    for (const data of [empty, complete, withDocuments(document('risk_assessment_methodology'))]) {
      const all = items(data);
      const summary = readinessSummary(all);
      expect(summary.done + summary.drafted + summary.missing.length).toBe(summary.tracked);
      expect(summary.review.every((entry) => entry.state === 'Review needed')).toBe(true);
      expect(summary.missing.every((entry) => entry.state === 'Missing')).toBe(true);
      expect(summary.missing.length).toBe(all.filter((entry) => entry.state === 'Missing').length);
      expect(summary.tracked + summary.review.length).toBeLessThanOrEqual(all.length);
    }
  });

  it('is the same for the Overview and the Audit file', () => {
    // Both pages read readinessSummary(readinessGroups(data)): one definition of a gap.
    const summary = readinessSummary(items(withDocuments(document('scope'))));
    expect(summary.missing.map((entry) => entry.ref)).not.toContain('4.3');
    expect(summary.missing.some((entry) => entry.documentation === 'optional')).toBe(false);
  });
});

describe('the next step', () => {
  it('starts a new Organization with its context (4.1)', () => {
    expect(nextStep(empty, items())).toEqual({
      text: 'Next on the checklist: Organization context.',
      to: '/documents?tab=organization_context',
      label: 'Open Documents',
    });
  });

  it('works down the checklist in order', () => {
    const started = withDocuments(document('scope'));
    expect(nextStep(empty, items(started)).to).toBe('/documents?tab=organization_context');
    const context = withDocuments(
      ...['scope', 'organization_context', 'interested_parties', 'legal_requirements'].map((kind) =>
        document(kind as DocumentKind),
      ),
    );
    expect(nextStep(empty, items(context)).to).toBe('/documents?tab=process_overview');
  });

  it('asks to finish a Document that was started', () => {
    const drafted = withDocuments(document('scope'), document('organization_context', false));
    expect(nextStep(empty, items(drafted)).to).toBe('/documents?tab=organization_context');
  });

  it('puts unconfirmed risks, then an open Risk assessment, first', () => {
    const unconfirmed = { ...empty, risks: [risk('R-01', false), risk('R-02', false)] };
    expect(nextStep(unconfirmed, items(unconfirmed)).text).toBe(
      '2 risks have no Confirmation yet.',
    );
    const open = { ...empty, risks: [risk('R-01')], assessments: [assessment(false)] };
    expect(nextStep(open, items(open)).to).toBe('/risks/assessments');
  });

  it('points to the Audit file once only reviews are left', () => {
    expect(nextStep(complete, items(complete))).toEqual({
      text: 'Everything Isolator can check is done. 3 items need your review.',
      to: '/audit-file',
      label: 'Open Audit file',
    });
  });
});

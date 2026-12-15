import { DOCUMENT_KIND_IDS, type DocumentKind } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { IsmsDocument } from '@/lib/documents';
import { readinessGroups, type ReadinessItem } from '@/lib/readiness';
import type { RiskCriteria } from '@/lib/risks';

type Data = Parameters<typeof readinessGroups>[0];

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

function data(documents: IsmsDocument[]): Data {
  return {
    risks: [],
    assessments: [],
    criteria: { saved: false } as RiskCriteria,
    soa: [],
    documents,
    nonconformities: [],
  };
}

function items(documents: IsmsDocument[]): ReadinessItem[] {
  return readinessGroups(data(documents)).flatMap((group) => group.items);
}

function item(documents: IsmsDocument[], ref: string, title: string) {
  const found = items(documents).find((entry) => entry.ref === ref && entry.title === title);
  if (!found) throw new Error(`No readiness item ${ref} ${title}`);
  return found;
}

const policy = (documents: IsmsDocument[]) => item(documents, '5.2', 'Information security policy');

describe('clause 5.2', () => {
  it('needs the information security policy', () => {
    expect(policy([]).state).toBe('Missing');
    expect(policy([document('information_security_policy', false)]).state).toBe('Drafted');
    expect(policy([document('information_security_policy')]).state).toBe('Done');
    expect(policy([]).where.to).toBe('/documents?tab=information_security_policy');
  });

  it('isn’t met by a generic, password or backup policy', () => {
    const others = [document('policy'), document('password_policy'), document('backup_policy')];
    expect(policy(others).state).toBe('Missing');
  });
});

describe('Documents the checklist asks for', () => {
  it('use the renamed kinds', () => {
    const methodology = item([], '6.1.2', 'Risk assessment methodology');
    expect(methodology.where.to).toBe('/documents?tab=risk_assessment_methodology');
    expect(item([document('risk_assessment_methodology')], '6.1.2', methodology.title).state).toBe(
      'Done',
    );

    const audit = item([], '9.2', 'Internal audit report');
    expect(audit.where.to).toBe('/documents?tab=internal_audit_report');
    expect(item([document('internal_audit_report')], '9.2', audit.title).state).toBe('Done');
    expect(item([document('audit_programme')], '9.2', audit.title).state).toBe('Missing');
  });

  it('count an empty Nonconformity register once an internal audit report is confirmed', () => {
    const handled = 'Nonconformities handled';
    expect(item([], '10.2', handled).state).toBe('Missing');
    expect(item([document('internal_audit_report', false)], '10.2', handled).state).toBe('Missing');
    expect(item([document('internal_audit_report')], '10.2', handled).state).toBe('Done');
  });

  it('are a few the standard asks for, not every kind in the catalog', () => {
    const asked = items([])
      .map((entry) => new URL(entry.where.to, 'http://x').searchParams)
      .filter((params) => params.has('tab'))
      .map((params) => params.get('tab'));
    const kinds = asked.filter((tab) => (DOCUMENT_KIND_IDS as string[]).includes(tab!));
    expect(kinds.sort()).toEqual([
      'awareness',
      'competence',
      'information_security_policy',
      'interested_parties',
      'internal_audit_report',
      'management_review',
      'objectives',
      'risk_assessment_methodology',
      'roles',
      'scope',
    ]);
  });
});

describe('records kept in their own registers', () => {
  it('aren’t met by a Document of the same name', () => {
    const documents = [
      document('statement_of_applicability'),
      document('risk_treatment_plan'),
      document('risk_register'),
      document('risk_assessment_results'),
      document('corrective_actions'),
    ];
    expect(item(documents, '6.1.3', 'Statement of Applicability').state).toBe('Missing');
    expect(item(documents, '6.1.3', 'Risk treatment plan').state).toBe('Missing');
    expect(item(documents, '6.1.2', 'First Risk assessment').state).toBe('Missing');
    for (const theme of ['A.5', 'A.6', 'A.7', 'A.8']) {
      expect(items(documents).find((entry) => entry.ref === theme)?.state).toBe('Missing');
    }
  });
});

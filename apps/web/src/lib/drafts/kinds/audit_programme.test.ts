import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { auditProgramme } from './audit_programme';
import { doc, draft, records } from './fixture';

const answers: Answers = {
  frequency: 'yearly',
  planned: [
    { date: '2027-03-10', area: 'Access control and backups', auditor: 'm3' },
    { date: '2027-09-15', area: 'Suppliers and incidents', auditor: 'm1' },
  ],
  criteria: 'ISO/IEC 27001, our Statement of Applicability and our own policies.',
  objectivity: 'No one audits their own work.',
  recipients: ['The management', 'The owners of the areas audited'],
};

const withReports = {
  documents: [
    ...records.documents,
    { ...doc('Internal audit report 2025', 'internal_audit_report', true), datedOn: '2025-11-20' },
    { ...doc('Internal audit report 2026', 'internal_audit_report', false), datedOn: '2026-11-05' },
  ],
};

describe('the internal audit programme draft', () => {
  it.each(['en', 'de'] as const)('in %s, has no gaps when everything is answered', (language) => {
    expect(countGaps(draft(auditProgramme, language, answers))).toBe(0);
  });

  it('names the scope Document, and how often audits run', () => {
    const content = draft(auditProgramme, 'en', answers);
    expect(content).toContain('The audits cover the ISMS within its scope, as set out in “Scope of the ISMS”.');
    expect(content).toContain('Internal audits run once a year.');
    expect(draft(auditProgramme, 'de', answers)).toContain('Interne Audits finden jährlich statt.');
  });

  it('lists every planned audit, with the auditor’s name and the date in the draft’s language', () => {
    expect(draft(auditProgramme, 'de', answers)).toContain(
      '- Datum: 10.03.2027\n  Bereich: Access control and backups\n  Auditor: Clara Vogel\n- Datum: 15.09.2027',
    );
  });

  it('lists the reports of earlier internal audits, newest first', () => {
    expect(draft(auditProgramme, 'en', answers, withReports)).toContain(
      'Reports of earlier internal audits in Isolator:\n- “Internal audit report 2026”, 2026-11-05\n- “Internal audit report 2025”, 2025-11-20',
    );
    expect(draft(auditProgramme, 'en', answers)).not.toContain('Reports of earlier internal audits');
  });

  it('suggests the open Nonconformities as areas to look at, and the Members as auditors', () => {
    const content = draft(auditProgramme, 'en', answers);
    expect(content).toContain('Suggestion, keep or delete: these open Nonconformities as areas to look at:\n- NC-001 Backups not tested since spring');
    expect(content).not.toContain('NC-002');
    expect(content).toContain(
      'Members in Isolator who could audit, as of 2026-12-16:\n- Anna Weber, Administrator\n- Ben Krause, Editor\n- Clara Vogel, Reviewer',
    );
  });

  it('sets the suggested areas and auditors apart from the planned audits', () => {
    expect(draft(auditProgramme, 'en', answers)).toContain(
      [
        '  Auditor: Anna Weber',
        '',
        'Suggestion, keep or delete: these open Nonconformities as areas to look at:',
        '- NC-001 Backups not tested since spring',
        '',
        'Members in Isolator who could audit, as of 2026-12-16:',
      ].join('\n'),
    );
  });

  it('marks what is not answered: the planned audits as one gap', () => {
    const content = draft(auditProgramme, 'en', {}, { documents: [] });
    expect(content).toContain('[[TODO: the title of the scope Document]]');
    expect(content).toContain('Internal audits run [[TODO: how often]].');
    expect(content).toContain('[[TODO: the planned audits, each with its date, area and auditor]]');
    expect(content).toContain('[[TODO: the criteria the audits check against]]');
    expect(content).toContain('[[TODO: how auditors stay objective]]');
    expect(content).toContain('[[TODO: who receives the results]]');
  });
});

import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import { prefilledAnswers } from '../answers';
import type { Answers } from '../types';
import { doc, draft, records, today } from './fixture';
import { managementReview } from './management_review';

const prefilled = prefilledAnswers(managementReview.questions, { records, today });

const answers: Answers = {
  ...prefilled,
  date: '2026-12-16',
  participants: 'Anna Weber\nThe management',
  previousActions: 'The backup tests decided last year started in November.',
  contextChanges: 'A new customer requires ISO 27001 certification.',
  feedback: 'Customers asked for our incident contact.',
  objectivesStatus: 'Two of three objectives were met.',
};

const withDocuments = {
  documents: [
    ...records.documents,
    { ...doc('Internal audit report 2026', 'internal_audit_report', true), datedOn: '2026-11-05' },
    doc('Information security objectives 2026', 'objectives', true),
  ],
};

const DECISIONS_EN = [
  '[[TODO: what management decided on improvements]]',
  '[[TODO: what management decided on changes to the ISMS]]',
  '[[TODO: what management decided on resources]]',
];

describe('the management review draft', () => {
  it('starts with the 12 months up to today', () => {
    expect(prefilled).toEqual({ from: '2025-12-17', to: '2026-12-16' });
  });

  it.each(['en', 'de'] as const)(
    'in %s, leaves exactly the three decisions as gaps when everything is answered',
    (language) => {
      expect(countGaps(draft(managementReview, language, answers, withDocuments))).toBe(3);
    },
  );

  it('always leaves the decisions to management', () => {
    const content = draft(managementReview, 'en', answers, withDocuments);
    expect(content).toContain(
      `11. Decisions\n- Improvements: ${DECISIONS_EN[0]}\n- Changes to the ISMS: ${DECISIONS_EN[1]}\n- Resources: ${DECISIONS_EN[2]}`,
    );
    expect(draft(managementReview, 'de', answers, withDocuments)).toContain(
      '- Verbesserungen: [[TODO: was die Geschäftsleitung zu Verbesserungen entschieden hat]]',
    );
  });

  it('names the review, its period and its basis', () => {
    const content = draft(managementReview, 'en', answers, withDocuments);
    expect(content).toContain(
      '- Date: 2026-12-16\n- Period reviewed: 2025-12-17 to 2026-12-16\n- Participants:\n  - Anna Weber\n  - The management',
    );
    expect(content).toContain(
      'Drafted on 2026-12-16. The figures under 5 are counted for the period reviewed. Isolator keeps no history of the figures under 6, so they are as they stood on 2026-12-16.',
    );
  });

  it('refers to the previous review, the latest internal audit report and the objectives', () => {
    const content = draft(managementReview, 'en', answers, withDocuments);
    expect(content).toContain('The previous management review is “Management review 2026”, confirmed on 2026-11-02.');
    expect(content).toContain('The latest internal audit report is “Internal audit report 2026”, dated 2026-11-05.');
    expect(content).toContain('The objectives are set out in “Information security objectives 2026”.');
  });

  it('gives the figures of the period and as of today', () => {
    const content = draft(managementReview, 'en', answers, withDocuments);
    expect(content).toContain('5. In the period reviewed\n- Incidents that occurred: 2 (INC-001, INC-002)');
    expect(content).toContain('6. As of 2026-12-16\nRisks are counted by their rating after treatment');
  });

  it('lists the Nonconformities of the period with their corrective actions', () => {
    expect(draft(managementReview, 'en', answers, withDocuments)).toContain(
      [
        '7. Nonconformities and corrective actions',
        '- NC-001 Backups not tested since spring: open',
        '  - Write a backup test plan: done on 2026-11-10',
        '  - Test the backup restore: open, Ben Krause, due 2027-01-15',
        '- NC-002 Visitor log missing: closed on 2026-01-15',
        '  - Put up a visitor log: done on 2026-01-10',
      ].join('\n'),
    );
  });

  it('lists a Nonconformity open for all of a past period, found before it and closed after it', () => {
    const past = { ...answers, from: '2025-02-01', to: '2025-06-30' };
    const throughout = { ...records.nonconformities[1], ref: 'NC-009', foundOn: '2025-01-10', closedOn: '2025-12-01' };
    const content = draft(managementReview, 'en', past, { ...withDocuments, nonconformities: [throughout] });
    expect(content).toContain('- NC-009 Visitor log missing: closed on 2025-12-01');
    expect(content).not.toContain('No Nonconformity was open, found or closed in the period reviewed.');
  });

  it('lists a Nonconformity closed on the first day of the period, and not one closed the day before', () => {
    const past = { ...answers, from: '2025-02-01', to: '2025-06-30' };
    const closed = (ref: string, closedOn: string) => ({ ...records.nonconformities[1], ref, foundOn: '2025-01-10', closedOn });
    const nonconformities = [closed('NC-008', '2025-01-31'), closed('NC-009', '2025-02-01')];
    const content = draft(managementReview, 'en', past, { ...withDocuments, nonconformities });
    expect(content).toContain('- NC-009 Visitor log missing: closed on 2025-02-01');
    expect(content).not.toContain('NC-008');
  });

  it('keeps the end of the period that was given, with a gap for the other', () => {
    const from = draft(managementReview, 'en', { ...answers, from: '2025-12-16', to: '' }, withDocuments);
    expect(from).toContain('- Period reviewed: 2025-12-16 to [[TODO: the end of the period]]');
    expect(from).toContain('5. In the period reviewed\n[[TODO: the period reviewed]]');
    expect(draft(managementReview, 'en', { ...answers, from: undefined, to: '2026-12-16' }, withDocuments)).toContain(
      '- Period reviewed: [[TODO: the start of the period]] to 2026-12-16',
    );
    expect(draft(managementReview, 'de', { ...answers, to: '' }, withDocuments)).toContain(
      '- Bewerteter Zeitraum: 17.12.2025 bis [[TODO: Ende des Zeitraums]]',
    );
    expect(draft(managementReview, 'de', { ...answers, from: '' }, withDocuments)).toContain(
      '- Bewerteter Zeitraum: [[TODO: Beginn des Zeitraums]] bis 16.12.2026',
    );
  });

  it('counts nothing for a period that ends before it starts, and says so', () => {
    const content = draft(managementReview, 'en', { ...answers, from: '2026-12-16', to: '2026-01-01' }, withDocuments);
    expect(content).toContain('- Period reviewed: [[TODO: a period that starts before it ends]]');
    expect(content).toContain('5. In the period reviewed\n[[TODO: a period that starts before it ends]]');
    expect(content).not.toContain('Incidents that occurred');
  });

  it('refers to the latest confirmed review as the previous one, not a newer draft', () => {
    // A newer review still being written, dated by its author.
    const draftReview = { ...doc('Management review 2027', 'management_review', false), datedOn: '2026-12-10' };
    const documents = [...withDocuments.documents, draftReview];
    expect(draft(managementReview, 'en', answers, { ...withDocuments, documents })).toContain(
      'The previous management review is “Management review 2026”',
    );
  });

  it('lists the open risk treatment Tasks', () => {
    expect(draft(managementReview, 'en', answers, withDocuments)).toContain(
      '10. Risk treatment\nOpen Tasks to treat risks:\n- R-02 Encrypt the laptops: overdue, Anna Weber, due 2026-12-01',
    );
  });

  it('marks the inputs nobody gave', () => {
    const content = draft(managementReview, 'en', {}, { documents: [] });
    for (const missing of [
      'when',
      'who took part',
      'what came of the decisions of the previous review, or that this is the first',
      'what has changed inside and outside the organization, and in what others require of it',
      'feedback from interested parties',
      'the results of the latest internal audit',
      'the Document with the information security objectives',
      'how far the objectives were met',
      'the period reviewed',
    ]) {
      expect(content).toContain(`[[TODO: ${missing}]]`);
    }
  });
});

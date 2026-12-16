import { countGaps } from '@isolator/document-kinds';
import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { documentControl } from './document_control';
import { draft } from './fixture';

const answers: Answers = {
  external: [{ document: 'Hosting contract with AWS', kept: 'Isolator, Supplier S-01' }],
  retention: [{ record: 'Audit reports', period: '3 years' }],
  outside: 'Signed contracts: the file server, folder Legal',
};

describe('the document control draft', () => {
  it.each(['en', 'de'] as const)('in %s, has every answer and no gaps when everything is known', (language) => {
    const content = draft(documentControl, language, answers);
    // The rules mention gaps without writing the marker, so this Document can be confirmed.
    expect(countGaps(content)).toBe(0);
    for (const fact of ['Acme GmbH', 'Hosting contract with AWS', '3 years', 'folder Legal', 'Clara Vogel']) {
      expect(content).toContain(fact);
    }
  });

  it('says how Isolator keeps Documents, as the code does it', () => {
    const content = draft(documentControl, 'en', answers);
    // DocumentsService.update refuses to change a confirmed version's content or date
    // ("Start a new version to change the content."), and startVersion only starts one once the
    // latest is confirmed (apps/api/src/documents/documents.service.ts).
    expect(content).toContain('The content and date of a confirmed version can’t be changed. A change needs a new version');
    // DocumentsService.confirm refuses a version with gaps, through countGaps (ADR 0011).
    expect(content).toContain('A version with an unfilled gap can’t be confirmed.');
    // DocumentsService.withdraw and reinstate take a reason; delete refuses a Document with a
    // confirmed version ("This Document has a Confirmation, so it stays. Withdraw it.").
    expect(content).toContain('Only a Document that was never confirmed can be deleted.');
    // A trigger refuses updates, deletes and truncation of audit_events
    // (apps/api/drizzle/0006_audit_trail_append_only.sql, ADR 0005).
    expect(content).toContain('Entries can only be added to the Audit trail, never changed or deleted.');
  });

  it('says who may do what, from the Role descriptions, with the Members in each Role', () => {
    // Every query on a customer-owned table is scoped by organization_id (AGENTS.md).
    expect(draft(documentControl, 'en', answers)).toContain('Only Members of Acme GmbH in Isolator can see its Documents.');
    // roleDescriptions in apps/web/src/lib/members.ts, which the API's role checks match (ADR 0007).
    expect(draft(documentControl, 'en', answers)).toContain(
      '- Editor: Ben Krause\n  Rights: Adds and changes records, and gives Confirmations.',
    );
    expect(draft(documentControl, 'de', answers)).toContain('- Reviewer: Clara Vogel\n  Rechte: Liest alles');
  });

  it('marks the outside documents, retention periods and documents outside Isolator when not given', () => {
    const content = draft(documentControl, 'en', {});
    expect(content).toContain('[[TODO: how long each kind of record is kept]]');
    expect(countGaps(content)).toBe(3);
  });
});

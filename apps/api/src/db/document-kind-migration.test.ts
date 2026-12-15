import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DOCUMENT_KIND_IDS } from '@isolator/document-kinds';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditTrailService } from '../audit/audit-trail';
import { DocumentsService } from '../documents/documents.service';
import { testDatabaseUrl } from '../test/database';
import { testFiles } from '../test/files';
import { createDb } from './client';

// An install from before the catalog: its database stops at the migration before it.
const DATABASE = 'isolator_test_document_kinds';
const LAST_MIGRATION_BEFORE = '0029_repository_scans';

const admin = postgres(testDatabaseUrl('postgres'), { max: 1, onnotice: () => {} });
const { db, client } = createDb(testDatabaseUrl(DATABASE));
const sql = postgres(testDatabaseUrl(DATABASE), { max: 1, onnotice: () => {} });

/** The migrations folder as it was before the catalog. */
function migrationsUpTo(tag: string) {
  const folder = mkdtempSync(join(tmpdir(), 'isolator-migrations-'));
  cpSync('./drizzle', folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: { idx: number; tag: string }[];
  };
  const last = journal.entries.findIndex((entry) => entry.tag === tag);
  journal.entries = journal.entries.slice(0, last + 1);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

const ids = {
  organization: randomUUID(),
  user: randomUUID(),
  member: randomUUID(),
  file: randomUUID(),
  control: randomUUID(),
  soaEntry: randomUUID(),
  methodology: randomUUID(),
  audit: randomUUID(),
  policy: randomUUID(),
};

beforeAll(async () => {
  await admin.unsafe(`drop database if exists ${DATABASE} with (force)`);
  await admin.unsafe(`create database ${DATABASE}`);
  const before = migrationsUpTo(LAST_MIGRATION_BEFORE);
  await migrate(db, { migrationsFolder: before });
  rmSync(before, { recursive: true, force: true });

  // Documents of the old kinds, with versions, Confirmations, an upload, Evidence and history.
  await sql`insert into organizations (id, name) values (${ids.organization}, 'Upgraded')`;
  await sql`insert into users (id, name, email) values (${ids.user}, 'Anna', ${`${ids.user}@example.com`})`;
  await sql`insert into members (id, organization_id, user_id, role)
    values (${ids.member}, ${ids.organization}, ${ids.user}, 'administrator')`;
  await sql`insert into stored_files
      (id, organization_id, driver, storage_key, name, content_type, size, sha256, uploaded_by_id)
    values (${ids.file}, ${ids.organization}, 'local', ${randomUUID()}, 'audit-2025.pdf',
      'application/pdf', 5, 'abc', ${ids.member})`;
  await sql`insert into documents (id, organization_id, title, kind, owner_id) values
    (${ids.methodology}, ${ids.organization}, 'Risk method', 'risk_methodology', ${ids.member}),
    (${ids.audit}, ${ids.organization}, 'Audit 2025', 'internal_audit', ${ids.member}),
    (${ids.policy}, ${ids.organization}, 'Information security policy', 'policy', ${ids.member})`;
  await sql`insert into document_versions
      (organization_id, document_id, version, content, stored_file_id, dated_on, created_by_id,
       confirmed_at, confirmed_by_id)
    values
      (${ids.organization}, ${ids.methodology}, 1, 'Likelihood times impact', null, '2025-01-15',
       ${ids.member}, '2025-01-20T10:00:00Z', ${ids.member}),
      (${ids.organization}, ${ids.methodology}, 2, 'Likelihood times impact, 1 to 5', null, null,
       ${ids.member}, null, null),
      (${ids.organization}, ${ids.audit}, 1, '', ${ids.file}, '2025-11-03',
       ${ids.member}, '2025-11-04T09:00:00Z', ${ids.member}),
      (${ids.organization}, ${ids.policy}, 1, 'We protect information.', null, null,
       ${ids.member}, '2025-02-01T08:00:00Z', ${ids.member})`;
  await sql`insert into controls (id, framework, ref, title, theme)
    values (${ids.control}, 'iso27001:2022', 'A.5.1', 'Policies for information security', 'organizational')`;
  await sql`insert into soa_entries (id, organization_id, control_id)
    values (${ids.soaEntry}, ${ids.organization}, ${ids.control})`;
  await sql`insert into evidence (organization_id, soa_entry_id, title, document_id, added_by_id)
    values (${ids.organization}, ${ids.soaEntry}, 'Risk method', ${ids.methodology}, ${ids.member})`;
  await sql`insert into audit_events
      (organization_id, member_id, member_name, action, record_type, record_id, record_label, after)
    values (${ids.organization}, ${ids.member}, 'Anna', 'document.added', 'document',
      ${ids.methodology}, 'Risk method', ${sql.json({ title: 'Risk method', kind: 'risk_methodology' })})`;

  await migrate(db, { migrationsFolder: './drizzle' });
});

afterAll(async () => {
  await sql.end();
  await client.end();
  await admin.unsafe(`drop database if exists ${DATABASE} with (force)`);
  await admin.end();
});

describe('upgrading to the Document kind catalog', () => {
  it('renames the two kinds in place and leaves a generic policy a policy', async () => {
    const rows = await sql<{ id: string; kind: string }[]>`select id, kind from documents`;
    expect(Object.fromEntries(rows.map((row) => [row.id, row.kind]))).toEqual({
      [ids.methodology]: 'risk_assessment_methodology',
      [ids.audit]: 'internal_audit_report',
      [ids.policy]: 'policy',
    });
  });

  it('ends with exactly the catalog’s kinds in the database', async () => {
    const [{ kinds }] = await sql<{ kinds: string[] }[]>`
      select enum_range(null::document_kind)::text[] as kinds`;
    expect([...kinds].sort()).toEqual([...DOCUMENT_KIND_IDS].sort());
  });

  it('keeps every version, Confirmation, upload and Evidence link', async () => {
    const documents = new DocumentsService(db, new AuditTrailService(db), testFiles(db).files);
    const methodology = await documents.get(ids.organization, ids.methodology);
    expect(methodology).toMatchObject({
      kind: 'risk_assessment_methodology',
      version: 2,
      versionInForce: 1,
      state: 'Draft',
      content: 'Likelihood times impact, 1 to 5',
      usedAsEvidence: [{ ref: 'A.5.1' }],
    });
    expect(methodology.versions.map((version) => [version.version, version.confirmedBy])).toEqual([
      [2, null],
      [1, 'Anna'],
    ]);

    const audit = await documents.get(ids.organization, ids.audit);
    expect(audit).toMatchObject({
      kind: 'internal_audit_report',
      state: 'Confirmed',
      datedOn: '2025-11-03',
      upload: { id: ids.file, name: 'audit-2025.pdf' },
    });
  });

  it('leaves the Audit trail as it was written', async () => {
    const [event] = await sql<{ after: { kind: string } }[]>`
      select after from audit_events where record_id = ${ids.methodology}`;
    expect(event.after.kind).toBe('risk_methodology');
  });
});

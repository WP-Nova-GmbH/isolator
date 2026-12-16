import { randomUUID } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { DOCUMENT_KIND_IDS, DOCUMENT_KINDS, documentKindRefs } from '@isolator/document-kinds';
import { ConflictException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { AuditTrailService } from '../audit/audit-trail';
import { ANNEX_A_2022 } from '../controls/annex-a-2022';
import { createDb } from '../db/client';
import { documentKind, documentVersions, members, organizations, users } from '../db/schema';
import type { CurrentMember } from '../members/current-member';
import { MembersService } from '../members/members.service';
import { testDatabaseUrl } from '../test/database';
import { testFiles } from '../test/files';
import { parseBody } from '../validation';
import { documentInput, DocumentsService, type DocumentInput } from './documents.service';

const { db, client } = createDb(testDatabaseUrl());
const { files } = testFiles(db);
const trail = new AuditTrailService(db);
const documents = new DocumentsService(db, trail, files);

const membersService = new MembersService(db);

afterAll(() => client.end());

async function addMember(organizationId: string, name: string): Promise<CurrentMember> {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${randomUUID()}@example.com` })
    .returning();
  const [member] = await db.insert(members).values({ organizationId, userId: user.id }).returning();
  return {
    id: member.id,
    organizationId,
    organizationName: 'Test',
    name,
    email: user.email,
    role: member.role,
  };
}

async function organization() {
  const [row] = await db.insert(organizations).values({ name: 'Test' }).returning();
  return {
    id: row.id,
    owner: await addMember(row.id, 'Owner'),
    colleague: await addMember(row.id, 'Colleague'),
  };
}

function input(ownerId: string, overrides: Partial<DocumentInput> = {}): DocumentInput {
  return {
    title: 'Access policy',
    kind: 'policy',
    ownerId,
    content: 'Rules',
    datedOn: null,
    ...overrides,
  };
}

const upload = (content = 'hello') => ({
  originalname: 'policy.pdf',
  mimetype: 'application/pdf',
  size: Buffer.byteLength(content),
  buffer: Buffer.from(content),
});

/** Documents no longer take uploads, but versions from before keep the file they had. */
async function uploadFromBefore(org: { id: string; owner: CurrentMember }, documentId: string) {
  const stored = await files.store(org.owner, upload());
  await db
    .update(documentVersions)
    .set({ storedFileId: stored.id })
    .where(
      and(
        eq(documentVersions.organizationId, org.id),
        eq(documentVersions.documentId, documentId),
        eq(documentVersions.version, 1),
      ),
    );
  return stored;
}

describe('Documents', () => {
  it('start as a draft at version 1', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    expect(await documents.get(org.id, id)).toMatchObject({
      state: 'Draft',
      version: 1,
      versionInForce: null,
      content: 'Rules',
      deletable: true,
    });
  });

  it('can change freely while a draft, and the trail keeps both texts', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.update(org.colleague, id, input(org.owner.id, { content: 'Better rules' }));
    await documents.update(org.colleague, id, input(org.owner.id, { content: 'Better rules' }));
    const { history, content, version } = await documents.get(org.id, id);
    expect(content).toBe('Better rules');
    expect(version).toBe(1);
    expect(history.map((event) => event.action)).toEqual(['document.changed', 'document.added']);
    expect(history[0]).toMatchObject({
      memberName: 'Colleague',
      before: { content: 'Rules' },
      after: { content: 'Better rules' },
    });
  });
});

describe('confirming a version', () => {
  it('needs content', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: '  ' }));
    await expect(documents.confirm(org.owner, id)).rejects.toThrow('Add content before confirming.');
  });

  it('is refused while the text still has gaps, and says how many', async () => {
    const org = await organization();
    const gaps = 'Sites: [[TODO: sites]]\nLeitung: [[TODO: Wer leitet das ISMS]]';
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: gaps }));
    await expect(documents.confirm(org.owner, id)).rejects.toThrow(ConflictException);
    await expect(documents.confirm(org.owner, id)).rejects.toThrow(
      'Fill in the 2 gaps marked [[TODO: …]] before confirming.',
    );
    await documents.update(
      org.owner,
      id,
      input(org.owner.id, { content: 'Sites: Berlin\nLeitung: [[TODO: Wer leitet das ISMS]]' }),
    );
    await expect(documents.confirm(org.owner, id)).rejects.toThrow(
      'Fill in the gap marked [[TODO: …]] before confirming.',
    );
    expect(await documents.get(org.id, id)).toMatchObject({ state: 'Draft', versionInForce: null });
  });

  it('goes through once the gaps are filled in', async () => {
    const org = await organization();
    const { id } = await documents.create(
      org.owner,
      input(org.owner.id, { content: 'Sites: [[TODO: sites]]' }),
    );
    await documents.update(org.owner, id, input(org.owner.id, { content: 'Sites: Berlin' }));
    await expect(documents.confirm(org.owner, id)).resolves.toEqual({ id });
  });

  it('takes a draft from before that holds only a file', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: '' }));
    await uploadFromBefore(org, id);
    await expect(documents.confirm(org.owner, id)).resolves.toEqual({ id });
  });

  it('puts it in force and freezes it', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.confirm(org.colleague, id);
    expect(await documents.get(org.id, id)).toMatchObject({
      state: 'Confirmed',
      versionInForce: 1,
      deletable: false,
    });
    await expect(documents.confirm(org.owner, id)).rejects.toThrow('already confirmed');
    await expect(
      documents.update(org.owner, id, input(org.owner.id, { content: 'Changed' })),
    ).rejects.toThrow('new version');
  });

  // A save and a confirmation at the same moment: each reads the version before the other writes.
  // Spying on the read hands it what the other request read, which the guard must catch.
  it('is refused when the text changed after it was checked, so a gap can’t slip through', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: 'Sites: Berlin' }));
    const checked = await documents['versions'](org.id, id);
    await documents.update(org.colleague, id, input(org.owner.id, { content: 'Sites: [[TODO: sites]]' }));
    vi.spyOn(documents as never as { versions: () => unknown }, 'versions').mockResolvedValueOnce(checked);
    await expect(documents.confirm(org.owner, id)).rejects.toThrow('changed while it was being confirmed');
    expect(await documents.get(org.id, id)).toMatchObject({ state: 'Draft', content: 'Sites: [[TODO: sites]]' });
  });

  it('happens once when two confirm the same draft at the same moment', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: 'Sites: Berlin' }));
    const read = await documents['versions'](org.id, id);
    await documents.confirm(org.colleague, id);
    vi.spyOn(documents as never as { versions: () => unknown }, 'versions').mockResolvedValueOnce(read);
    await expect(documents.confirm(org.owner, id)).rejects.toThrow('changed while it was being confirmed');
    const { history } = await documents.get(org.id, id);
    expect(history.filter(({ action }) => action === 'document.confirmed')).toHaveLength(1);
  });

  it('can’t be undone by a save that read the version while it was a draft', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id, { content: 'Sites: Berlin' }));
    const read = await documents['latest'](org.id, id);
    await documents.confirm(org.owner, id);
    vi.spyOn(documents as never as { latest: () => unknown }, 'latest').mockResolvedValueOnce(read);
    await expect(
      documents.update(org.colleague, id, input(org.owner.id, { content: 'Sites: [[TODO: sites]]' })),
    ).rejects.toThrow('confirmed meanwhile');
    expect(await documents.get(org.id, id)).toMatchObject({ state: 'Confirmed', content: 'Sites: Berlin' });
  });

  it('keeps the title and owner editable on a confirmed version', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.confirm(org.owner, id);
    await documents.update(org.owner, id, input(org.colleague.id, { title: 'Renamed' }));
    expect(await documents.get(org.id, id)).toMatchObject({
      title: 'Renamed',
      ownerName: 'Colleague',
      state: 'Confirmed',
    });
  });
});

describe('source dates', () => {
  it('are kept apart from when the version was added, and may be unknown', async () => {
    const org = await organization();
    const { id } = await documents.create(
      org.owner,
      input(org.owner.id, { kind: 'risk_assessment_methodology', datedOn: '2024-03-01' }),
    );
    const document = await documents.get(org.id, id);
    expect(document).toMatchObject({ kind: 'risk_assessment_methodology', datedOn: '2024-03-01' });
    expect(document.versions[0].datedOn).toBe('2024-03-01');
    expect(document.versions[0].createdAt.toISOString().slice(0, 10)).not.toBe('2024-03-01');

    await documents.update(org.owner, id, input(org.owner.id, { datedOn: null }));
    expect(await documents.get(org.id, id)).toMatchObject({ datedOn: null });
    expect((await documents.get(org.id, id)).history[0]).toMatchObject({
      before: { datedOn: '2024-03-01' },
      after: { datedOn: null },
    });
  });

  it('stay as confirmed, and a new version starts without one', async () => {
    const org = await organization();
    const { id } = await documents.create(
      org.owner,
      input(org.owner.id, { kind: 'inventory', datedOn: '2025-06-30' }),
    );
    await documents.confirm(org.owner, id);
    await expect(
      documents.update(org.owner, id, input(org.owner.id, { datedOn: '2025-07-01' })),
    ).rejects.toThrow('Start a new version to change its date.');

    await documents.startVersion(org.owner, id);
    expect(await documents.get(org.id, id)).toMatchObject({ version: 2, datedOn: null });
    expect((await documents.get(org.id, id)).versions.map((v) => v.datedOn)).toEqual([
      null,
      '2025-06-30',
    ]);
  });
});

describe('a new version', () => {
  it('starts from the last text, and the old one stays in force until it is confirmed', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await expect(documents.startVersion(org.owner, id)).rejects.toThrow('still a draft');
    await documents.confirm(org.owner, id);
    await documents.startVersion(org.colleague, id);

    let document = await documents.get(org.id, id);
    expect(document).toMatchObject({ version: 2, versionInForce: 1, state: 'Draft', content: 'Rules' });

    await documents.update(org.owner, id, input(org.owner.id, { content: 'New rules' }));
    await documents.confirm(org.owner, id);
    document = await documents.get(org.id, id);
    expect(document).toMatchObject({ version: 2, versionInForce: 2, state: 'Confirmed' });
    expect(document.versions.map(({ version }) => version)).toEqual([2, 1]);
    expect(document.history[0]).toMatchObject({
      action: 'document.confirmed',
      before: { version: 1, content: 'Rules' },
      after: { version: 2, content: 'New rules' },
    });
  });
});

describe('files uploaded before', () => {
  it('stay readable with their version, and aren’t carried into the next one', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    const stored = await uploadFromBefore(org, id);
    expect((await documents.get(org.id, id)).upload).toMatchObject({
      id: stored.id,
      contentType: 'application/pdf',
    });
    await documents.confirm(org.owner, id);

    await documents.startVersion(org.owner, id);
    const document = await documents.get(org.id, id);
    expect(document.upload).toBeNull();
    expect(document.versions[1].upload?.id).toBe(stored.id);
    const { file, stream } = await files.open(org.id, stored.id);
    expect(file.name).toBe('policy.pdf');
    expect(await text(stream)).toBe('hello');
    await expect(files.removeUnlinked(org.id, stored.id)).rejects.toThrow('in use');
  });

  it('stay out of another Organization’s reach', async () => {
    const a = await organization();
    const b = await organization();
    const { id } = await documents.create(a.owner, input(a.owner.id));
    const stored = await uploadFromBefore(a, id);
    await expect(files.open(b.id, stored.id)).rejects.toThrow('does not exist');
  });
});

describe('withdrawing a Document', () => {
  it('moves it out of the list, freezes it, and can be undone', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.confirm(org.owner, id);
    await documents.withdraw(org.colleague, id, 'Merged into the main policy');

    expect(await documents.list(org.id)).toEqual([]);
    const [withdrawn] = await documents.list(org.id, 'withdrawn');
    expect(withdrawn).toMatchObject({ state: 'Withdrawn', withdrawnReason: 'Merged into the main policy' });
    await expect(documents.startVersion(org.owner, id)).rejects.toThrow('Reinstate');
    await expect(documents.update(org.owner, id, input(org.owner.id))).rejects.toThrow('Reinstate');

    await documents.reinstate(org.owner, id, 'Needed again');
    expect((await documents.get(org.id, id)).state).toBe('Confirmed');
  });

  it('goes to whoever reinstates it if its owner has left', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.colleague.id));
    await documents.withdraw(org.owner, id, 'Merged');
    await membersService.remove(org.owner, org.colleague.id, 'Left');
    await documents.reinstate(org.owner, id, 'Needed again');

    const record = await documents.get(org.id, id);
    expect(record).toMatchObject({ ownerId: org.owner.id, ownerName: 'Owner' });
    expect(record.history[0]).toMatchObject({
      action: 'document.reinstated',
      before: { ownerName: 'Colleague' },
      after: { ownerName: 'Owner' },
    });
  });
});

describe('deleting a Document', () => {
  it('takes it and its uploads away, and keeps it in the Audit trail', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    const stored = await uploadFromBefore(org, id);
    await documents.delete(org.colleague, id, 'Made by mistake');

    expect(await documents.list(org.id)).toEqual([]);
    await expect(documents.get(org.id, id)).rejects.toThrow('does not exist');
    await expect(files.open(org.id, stored.id)).rejects.toThrow('does not exist');
    expect((await trail.list(org.id)).events[0]).toMatchObject({
      action: 'document.deleted',
      recordLabel: 'Access policy',
      reason: 'Made by mistake',
      before: { content: 'Rules' },
    });
  });

  it('is refused once a version has been confirmed', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.confirm(org.owner, id);
    await expect(documents.delete(org.owner, id, 'Mistake')).rejects.toThrow('stays');
  });

  it('is refused once it is withdrawn', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.withdraw(org.owner, id, 'Merged');
    await expect(documents.delete(org.owner, id, 'Mistake')).rejects.toThrow('Reinstate');
  });
});

describe('tenancy', () => {
  it('keeps one Organization’s Documents from another', async () => {
    const a = await organization();
    const b = await organization();
    const { id } = await documents.create(a.owner, input(a.owner.id));
    expect(await documents.list(b.id)).toEqual([]);
    await expect(documents.get(b.id, id)).rejects.toThrow('does not exist');
    await expect(documents.update(b.owner, id, input(b.owner.id))).rejects.toThrow('does not exist');
    await expect(documents.confirm(b.owner, id)).rejects.toThrow('does not exist');
    await expect(documents.delete(b.owner, id, 'x')).rejects.toThrow('does not exist');
    await expect(documents.create(a.owner, input(b.owner.id))).rejects.toThrow('Choose an owner');
  });
});

describe('Document kinds', () => {
  it('are the catalog’s, in the database as in the API', async () => {
    const [{ kinds }] = await db.execute<{ kinds: string[] }>(
      sql`select enum_range(null::document_kind)::text[] as kinds`,
    );
    expect([...kinds].sort()).toEqual([...DOCUMENT_KIND_IDS].sort());
    expect(documentKind.enumValues).toEqual(DOCUMENT_KIND_IDS);
    expect(documentInput.shape.kind.options).toEqual(DOCUMENT_KIND_IDS);
  });

  it('can each be given to a new Document', async () => {
    const org = await organization();
    for (const kind of DOCUMENT_KIND_IDS) {
      await documents.create(org.owner, input(org.owner.id, { title: kind, kind }));
    }
    const listed = await documents.list(org.id);
    expect(listed.map((document) => document.kind).sort()).toEqual([...DOCUMENT_KIND_IDS].sort());
  });

  it('can change on an existing Document, and the trail keeps both', async () => {
    const org = await organization();
    const { id } = await documents.create(org.owner, input(org.owner.id));
    await documents.confirm(org.owner, id);
    await documents.update(
      org.owner,
      id,
      input(org.owner.id, { kind: 'information_security_policy' }),
    );
    const document = await documents.get(org.id, id);
    expect(document).toMatchObject({ kind: 'information_security_policy', state: 'Confirmed' });
    expect(document.history[0]).toMatchObject({
      action: 'document.changed',
      before: { kind: 'policy' },
      after: { kind: 'information_security_policy' },
    });
  });

  it('refuse a kind Isolator doesn’t have, including a renamed one', () => {
    const body = (kind: unknown) => ({ ...input(randomUUID()), kind });
    expect(parseBody(documentInput, body('backup_policy')).kind).toBe('backup_policy');
    for (const kind of ['made_up', 'risk_methodology', 'internal_audit', '', null, 7]) {
      expect(() => parseBody(documentInput, body(kind))).toThrow('Choose a kind from the list.');
    }
  });

  it('refer only to Annex A controls in the catalog', () => {
    const refs = new Set(ANNEX_A_2022.map((control) => control.ref));
    for (const kind of DOCUMENT_KINDS) {
      for (const ref of kind.controlRefs) expect(refs, `${kind.id}: ${ref}`).toContain(ref);
    }
    expect(DOCUMENT_KINDS.some((kind) => documentKindRefs(kind).length > 0)).toBe(true);
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq, inArray } from 'drizzle-orm';
import { AssetsController } from '../assets/assets.controller';
import { openClerkAccounts, type Auth, type AuthSession, type Person } from '../auth/auth';
import { createDb } from '../db/client';
import { DraftingController } from '../drafting/drafting.controller';
import { members, organizations, sessions, users } from '../db/schema';
import { SuppliersController } from '../suppliers/suppliers.controller';
import { testDatabaseUrl } from '../test/database';
import {
  AllowedFor,
  MemberGuard,
  UserGuard,
  type CurrentMember,
  type CurrentUser,
  type Role,
} from './current-member';

const { db, client } = createDb(testDatabaseUrl());
const signedIn = new Map<string, AuthSession>();
const people = new Map<string, Person>();
/**
 * What Clerk answers when asked to open an account for an address: its id, or an error. Any other
 * address gets null, as if Clerk had it already, so no test links another test file's people.
 */
const opening = new Map<string, string | Error>();
const asked: { name: string; email: string }[] = [];
const auth: Auth = {
  session: async (authorization) => signedIn.get(authorization ?? '') ?? null,
  person: async (clerkUserId) => people.get(clerkUserId)!,
  openAccount: async (person) => {
    asked.push(person);
    const answer = opening.get(person.email);
    if (answer instanceof Error) throw answer;
    return answer ?? null;
  },
};
const memberGuard = new MemberGuard(auth, db, new Reflector());
const userGuard = new UserGuard(auth, db);

afterAll(() => client.end());

interface TestRequest {
  method: string;
  headers: { authorization?: string };
  member?: CurrentMember;
  user?: CurrentUser;
}

/** A controller method, or a stand-in for one, with its decorators. */
type Handler = (...args: never[]) => unknown;

/**
 * A request to a route. `handler` stands in for the controller method and `controller` for its
 * class, each with its decorators.
 */
function requestWith(authorization?: string, method = 'GET', handler: Handler = () => {}, controller: unknown = class {}) {
  const request: TestRequest = { method, headers: { authorization } };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => controller,
  } as unknown as ExecutionContext;
  return { request, context };
}

/** A route method carrying @AllowedFor(...roles). */
function routeFor(...roles: Role[]) {
  const route = () => {};
  AllowedFor(...roles)(route, 'route', { value: route });
  return route;
}

function email() {
  return `${randomUUID()}@example.com`;
}

/** Someone with a Clerk account. Returns a header that signs them in, in a session of its own. */
function signIn(person: Partial<Person> = {}) {
  const clerkUserId = person.clerkUserId ?? randomUUID();
  people.set(clerkUserId, { clerkUserId, name: 'Someone', email: email(), ...person });
  const authorization = `Bearer ${randomUUID()}`;
  signedIn.set(authorization, { id: randomUUID(), clerkUserId });
  return authorization;
}

async function signedInUser(authorization: string) {
  const { request, context } = requestWith(authorization);
  await userGuard.canActivate(context);
  return request.user!;
}

async function join(userId: string, name = 'Test', role: Role = 'editor') {
  const [organization] = await db.insert(organizations).values({ name }).returning();
  const [member] = await db
    .insert(members)
    .values({ organizationId: organization.id, userId, role })
    .returning();
  return member;
}

/** A signed-in Member with a role, and a way to make requests as them. */
async function memberWith(role: Role) {
  const authorization = signIn();
  const user = await signedInUser(authorization);
  await join(user.id, 'Test', role);
  return (method: string, handler?: Handler, controller?: unknown) =>
    memberGuard.canActivate(requestWith(authorization, method, handler, controller).context);
}

describe('MemberGuard', () => {
  it('refuses a request with no session', async () => {
    await expect(memberGuard.canActivate(requestWith().context)).rejects.toThrow('Sign in first.');
  });

  it('refuses a token Clerk doesn’t vouch for', async () => {
    const { context } = requestWith('Bearer made-up');
    await expect(memberGuard.canActivate(context)).rejects.toThrow('Sign in first.');
  });

  it('finds the Member a session belongs to', async () => {
    const authorization = signIn();
    const user = await signedInUser(authorization);
    const member = await join(user.id);
    const { request, context } = requestWith(authorization);
    await memberGuard.canActivate(context);
    expect(request.member).toMatchObject({
      id: member.id,
      organizationId: member.organizationId,
      name: 'Someone',
    });
  });

  it('works in the Organization the session chose', async () => {
    const authorization = signIn();
    const user = await signedInUser(authorization);
    await join(user.id, 'First');
    const second = await join(user.id, 'Second');

    const { request, context } = requestWith(authorization);
    await memberGuard.canActivate(context);
    expect(request.member?.organizationName).toBe('First');

    await db
      .update(sessions)
      .set({ activeOrganizationId: second.organizationId })
      .where(eq(sessions.id, user.sessionId));
    const again = requestWith(authorization);
    await memberGuard.canActivate(again.context);
    expect(again.request.member?.organizationName).toBe('Second');
  });

  it('keeps a choice to the session that made it', async () => {
    const clerkUserId = randomUUID();
    const first = signIn({ clerkUserId });
    const user = await signedInUser(first);
    await join(user.id, 'First');
    const second = await join(user.id, 'Second');
    await db
      .update(sessions)
      .set({ activeOrganizationId: second.organizationId })
      .where(eq(sessions.id, user.sessionId));

    const { request, context } = requestWith(signIn({ clerkUserId }));
    await memberGuard.canActivate(context);
    expect(request.member?.organizationName).toBe('First');
  });

  it('ignores a chosen Organization its user has been removed from', async () => {
    const authorization = signIn();
    const user = await signedInUser(authorization);
    const first = await join(user.id, 'First');
    const second = await join(user.id, 'Second');
    await db
      .update(members)
      .set({ removedAt: new Date(), removedReason: 'Left' })
      .where(eq(members.id, second.id));
    await db
      .update(sessions)
      .set({ activeOrganizationId: second.organizationId })
      .where(eq(sessions.id, user.sessionId));

    const { request, context } = requestWith(authorization);
    await memberGuard.canActivate(context);
    expect(request.member?.organizationId).toBe(first.organizationId);
  });

  it('refuses someone signed in who belongs to no Organization', async () => {
    const { context } = requestWith(signIn());
    await expect(memberGuard.canActivate(context)).rejects.toThrow('not a Member');
  });
});

describe('roles', () => {
  it('let every Member read', async () => {
    for (const role of ['administrator', 'editor', 'reviewer', 'auditor'] as const) {
      await expect((await memberWith(role))('GET')).resolves.toBe(true);
    }
  });

  it('let Administrators and Editors change records, and nobody else', async () => {
    await expect((await memberWith('administrator'))('POST')).resolves.toBe(true);
    await expect((await memberWith('editor'))('PUT')).resolves.toBe(true);
    await expect((await memberWith('reviewer'))('PUT')).rejects.toThrow(
      'As a Reviewer you can give Confirmations, but not change records.',
    );
    await expect((await memberWith('auditor'))('DELETE')).rejects.toThrow(
      'As an Auditor you can read this ISMS, but not change it.',
    );
  });

  it('let Reviewers give Confirmations, but never Auditors', async () => {
    const confirmation = routeFor('administrator', 'editor', 'reviewer');
    await expect((await memberWith('reviewer'))('POST', confirmation)).resolves.toBe(true);
    await expect((await memberWith('auditor'))('POST', confirmation)).rejects.toThrow('Auditor');
  });

  it('keep managing Members to Administrators', async () => {
    const administration = routeFor('administrator');
    await expect((await memberWith('administrator'))('POST', administration)).resolves.toBe(true);
    await expect((await memberWith('editor'))('POST', administration)).rejects.toThrow(
      'Only an Administrator can do this.',
    );
  });

  it('let Administrators and Editors import a register, and every Member export it', async () => {
    for (const Controller of [AssetsController, SuppliersController]) {
      const { previewImport, import: importFile, export: exportFile } = Controller.prototype;
      for (const route of [previewImport, importFile]) {
        await expect((await memberWith('editor'))('POST', route)).resolves.toBe(true);
        await expect((await memberWith('reviewer'))('POST', route)).rejects.toThrow('Reviewer');
        await expect((await memberWith('auditor'))('POST', route)).rejects.toThrow('Auditor');
      }
      await expect((await memberWith('auditor'))('GET', exportFile)).resolves.toBe(true);
    }
  });

  it('let Administrators and Editors draft with Claude, and every Member see whether they can', async () => {
    const { chat, answers, status } = DraftingController.prototype;
    for (const route of [chat, answers]) {
      await expect((await memberWith('editor'))('POST', route, DraftingController)).resolves.toBe(true);
      await expect((await memberWith('reviewer'))('POST', route, DraftingController)).rejects.toThrow('Reviewer');
      await expect((await memberWith('auditor'))('POST', route, DraftingController)).rejects.toThrow('Auditor');
    }
    await expect((await memberWith('auditor'))('GET', status, DraftingController)).resolves.toBe(true);
  });

  it('put the role on the Member', async () => {
    const authorization = signIn();
    const user = await signedInUser(authorization);
    await join(user.id, 'Test', 'reviewer');
    const { request, context } = requestWith(authorization);
    await memberGuard.canActivate(context);
    expect(request.member?.role).toBe('reviewer');
  });
});

describe('UserGuard', () => {
  it('lets through someone with no Organization yet', async () => {
    const address = email();
    const user = await signedInUser(signIn({ email: address }));
    expect(user).toMatchObject({ email: address, isOperator: false });
  });

  it('refuses a request with no session', async () => {
    await expect(userGuard.canActivate(requestWith().context)).rejects.toThrow('Sign in first.');
  });
});

describe('a first sign-in', () => {
  it('finds someone added before they had a Clerk account, by their verified email', async () => {
    const address = email();
    const [added] = await db
      .insert(users)
      .values({ name: 'Added Earlier', email: address })
      .returning();
    const clerkUserId = randomUUID();

    const user = await signedInUser(signIn({ clerkUserId, email: address, name: null }));

    expect(user).toMatchObject({ id: added.id, name: 'Added Earlier' });
    const [row] = await db.select().from(users).where(eq(users.id, added.id));
    expect(row.clerkUserId).toBe(clerkUserId);
  });

  it('refuses an address Clerk hasn’t verified, even if it matches someone', async () => {
    const address = email();
    const [added] = await db.insert(users).values({ name: 'Target', email: address }).returning();
    people.set('unverified', { clerkUserId: 'unverified', name: 'Mallory', email: null });
    const authorization = `Bearer ${randomUUID()}`;
    signedIn.set(authorization, { id: randomUUID(), clerkUserId: 'unverified' });

    await expect(userGuard.canActivate(requestWith(authorization).context)).rejects.toThrow(
      'Verify your email',
    );
    const [row] = await db.select().from(users).where(eq(users.id, added.id));
    expect(row.clerkUserId).toBeNull();
  });

  it('never takes over someone already linked to another Clerk account', async () => {
    const address = email();
    const owner = await signedInUser(signIn({ email: address, name: 'Owner' }));

    const other = await signedInUser(signIn({ email: address, name: 'Other' }));

    expect(other.id).not.toBe(owner.id);
    const [row] = await db.select().from(users).where(eq(users.id, owner.id));
    expect(row.name).toBe('Owner');
  });

  it('uses the email when Clerk has no name', async () => {
    const address = email();
    const user = await signedInUser(signIn({ email: address, name: null }));
    expect(user.name).toBe(address);
  });

  it('picks up a change made in Clerk, the next time someone signs in', async () => {
    const clerkUserId = randomUUID();
    const before = await signedInUser(signIn({ clerkUserId, name: 'Old Name' }));

    const address = email();
    const after = await signedInUser(signIn({ clerkUserId, name: 'New Name', email: address }));

    expect(after).toMatchObject({ id: before.id, name: 'New Name', email: address });
  });

  it('survives several requests arriving at once', async () => {
    const authorization = signIn();
    const results = await Promise.all([1, 2, 3, 4].map(() => signedInUser(authorization)));
    expect(new Set(results.map(({ id }) => id)).size).toBe(1);
  });
});

describe('opening Clerk accounts for people from before Clerk', () => {
  async function memberFromBefore(name: string) {
    const [user] = await db.insert(users).values({ name, email: email() }).returning();
    const member = await join(user.id);
    return { user, member };
  }

  it('opens one under the address Isolator has, so a Member signs in without signing up', async () => {
    const { user, member } = await memberFromBefore('Jonas Weber');
    const clerkUserId = randomUUID();
    opening.set(user.email, clerkUserId);

    await openClerkAccounts(auth, db);

    expect(asked).toContainEqual({ name: 'Jonas Weber', email: user.email });
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row.clerkUserId).toBe(clerkUserId);
    const { request, context } = requestWith(signIn({ clerkUserId, email: user.email }));
    await memberGuard.canActivate(context);
    expect(request.member?.id).toBe(member.id);
  });

  it('leaves out people who can no longer open anything', async () => {
    const { user: left, member } = await memberFromBefore('Left');
    await db
      .update(members)
      .set({ removedAt: new Date(), removedReason: 'Left' })
      .where(eq(members.id, member.id));
    const [nobody] = await db.insert(users).values({ name: 'Nobody', email: email() }).returning();
    opening.set(left.email, randomUUID());
    opening.set(nobody.email, randomUUID());

    await openClerkAccounts(auth, db);

    const addresses = asked.map(({ email }) => email);
    expect(addresses).not.toContain(left.email);
    expect(addresses).not.toContain(nobody.email);
  });

  it('carries on past someone Clerk refuses, who stays waiting for the next try', async () => {
    const { user: refused } = await memberFromBefore('Refused');
    const { user: next } = await memberFromBefore('Next');
    opening.set(refused.email, new Error('Clerk is down'));
    opening.set(next.email, randomUUID());

    const { failed } = await openClerkAccounts(auth, db);

    expect(failed).toContainEqual({ userId: refused.id, error: expect.any(Error) });
    const rows = await db.select().from(users).where(inArray(users.id, [refused.id, next.id]));
    expect(rows.find(({ id }) => id === refused.id)?.clerkUserId).toBeNull();
    expect(rows.find(({ id }) => id === next.id)?.clerkUserId).toBe(opening.get(next.email));
  });
});

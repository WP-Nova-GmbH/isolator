import { getToken } from '@clerk/react';
import { redirect } from 'react-router';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface ApiRequest {
  method?: string;
  /** Sent as JSON, or as it is if it's a FormData. */
  body?: unknown;
  /** For what works without signing in, so it doesn't wait for Clerk to load. */
  signedOut?: boolean;
  /** Cancels the request, such as a chat reply nobody waits for any more. */
  signal?: AbortSignal;
}

/** The first signs that someone is back after a pause; their click comes later. */
const RETURN_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'focus', 'pageshow', 'online'];

/**
 * Clerk's session token lives 60 s and only renews while the tab is active, so after a pause
 * (tab in the background, laptop asleep) the first request waits for a new one. This renews it
 * as soon as the user is back, so their click doesn't wait. A still-valid token comes from
 * Clerk's cache, and a request that comes first still waits for the token in apiResponse.
 */
export function renewSessionOnReturn() {
  let last = 0;
  const renew = () => {
    // Pointer moves come in bursts: one renewal every few seconds is plenty.
    if (document.visibilityState !== 'visible' || Date.now() - last < 5000) return;
    last = Date.now();
    void getToken().catch(() => null);
  };
  for (const type of RETURN_EVENTS) window.addEventListener(type, renew, { passive: true });
  // Shown again, or unfrozen after the browser parked the tab.
  document.addEventListener('visibilitychange', renew);
  document.addEventListener('resume', renew);
}

/** The raw response, for anything that isn't JSON. Throws ApiError on a refusal. */
export async function apiResponse(path: string, { method, body, signedOut, signal }: ApiRequest = {}) {
  const isJson = body !== undefined && !(body instanceof FormData);
  const token = signedOut ? null : await getToken();
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(isJson && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: isJson ? JSON.stringify(body) : (body as FormData | undefined),
    signal,
  });
  // A token the API refuses stays an error: signing in again would only bring it back here.
  if (response.status === 401 && !token) throw redirect('/sign-in');
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new ApiError(response.status, error?.message ?? response.statusText);
  }
  return response;
}

export async function api<T = void>(path: string, init: ApiRequest = {}): Promise<T> {
  const response = await apiResponse(path, init);
  return (response.status === 204 ? undefined : response.json()) as Promise<T>;
}

export type ActionResult = { error?: string; saved?: boolean } | null;

/** A request's result for a page to show, for actions that also redirect or return a link. */
export async function refused<T>(run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) return { error: error.message };
    throw error;
  }
}

/** Runs an action's API calls. A refusal comes back as a message for the page to show. */
export async function attempt(run: () => Promise<unknown>): Promise<ActionResult> {
  return refused(async () => {
    await run();
    return { saved: true };
  });
}

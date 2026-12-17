import { api, apiResponse } from '@/lib/api';
import type { Answers, DraftRecords, Language, Question } from './types';

// Talking to Claude about a draft, through the API, which holds the install's key. The browser
// keeps the conversation; the API keeps nothing. See spec/SPEC-document-drafts-chat.md.

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatContext {
  /** Sent as JSON, which leaves out how each question is prefilled. */
  questions: readonly Question[];
  answers: Answers;
  records: DraftRecords;
  /** Claude's briefing first, then the Member and Claude in turn. */
  messages: readonly ChatMessage[];
}

/** What went wrong, in a sentence the chat can show as it is. */
export class ChatError extends Error {}

type ChatEvent = { type: 'text'; text: string } | { type: 'done' } | { type: 'error'; message: string };

/**
 * Claude's next reply, handed on piece by piece as it arrives. Resolves once it is complete,
 * and rejects with a ChatError when it can't be, or with the signal's reason when cancelled.
 */
export async function chatReply(
  kind: string,
  context: ChatContext,
  { onText, signal }: { onText: (text: string) => void; signal?: AbortSignal },
): Promise<void> {
  const response = await apiResponse(`/drafting/${kind}/chat`, { method: 'POST', body: context, signal });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  signal?.addEventListener('abort', () => void reader.cancel(), { once: true });

  let buffered = '';
  for (;;) {
    const { value, done } = await reader.read();
    signal?.throwIfAborted();
    if (done) break;
    buffered += value;
    // A line can arrive in pieces: only whole lines are read, the rest waits for the next chunk.
    const lines = buffered.split('\n');
    buffered = lines.pop()!;
    for (const line of lines.filter((entry) => entry.trim())) {
      const event = JSON.parse(line) as ChatEvent;
      if (event.type === 'text') onText(event.text);
      else if (event.type === 'error') throw new ChatError(event.message);
      else if (event.type === 'done') return;
      // Anything else, such as a later API's keep-alive, isn't for the Member.
    }
  }
  throw new ChatError('The connection to Claude ended before the reply was complete. Try again.');
}

/** The answers the finished conversation settled, as Claude gives them, still to be checked. */
export async function chatAnswers(
  kind: string,
  context: ChatContext & { language: Language },
  signal?: AbortSignal,
): Promise<unknown> {
  const { answers } = await api<{ answers: unknown }>(`/drafting/${kind}/answers`, {
    method: 'POST',
    body: context,
    signal,
  });
  return answers;
}

/**
 * The conversation after a reply failed. The Member's message Claude didn't answer comes back out,
 * to change or send again, so the chat never waits on a reply that isn't coming.
 */
export function afterFailedReply(history: readonly ChatMessage[]): { messages: ChatMessage[]; unsent: string } {
  const last = history.at(-1);
  return last?.role === 'user' ? { messages: history.slice(0, -1), unsent: last.text } : { messages: [...history], unsent: '' };
}

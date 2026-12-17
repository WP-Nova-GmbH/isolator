import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real module signs requests in with Clerk; here each request gets the response a test sets.
const sent: { path: string; init: { body?: unknown; signal?: AbortSignal } }[] = [];
let respond: () => Response;
vi.mock('@/lib/api', () => ({
  apiResponse: async (path: string, init: { body?: unknown; signal?: AbortSignal }) => {
    sent.push({ path, init });
    return respond();
  },
  api: async (path: string, init: { body?: unknown }) => {
    sent.push({ path, init });
    return { answers: { activities: 'We sell bikes online.' } };
  },
}));

const { afterFailedReply, chatAnswers, chatReply, ChatError } = await import('./chat');
const { records } = await import('./kinds/fixture');
const { scope } = await import('./kinds/scope');

/** A response whose body arrives in exactly these chunks. */
function streamed(...chunks: string[]) {
  return () =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
          controller.close();
        },
      }),
    );
}

const context = { questions: scope.questions, answers: {}, records, messages: [] };

async function reply(signal?: AbortSignal) {
  const pieces: string[] = [];
  await chatReply('scope', context, { onText: (text) => pieces.push(text), signal });
  return pieces;
}

describe('a chat reply', () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it('hands on the text in order, even when a line arrives in pieces', async () => {
    respond = streamed('{"type":"text","text":"The scope "}\n{"type":"te', 'xt","text":"says what"}\n', '{"type":"done"}\n');
    expect(await reply()).toEqual(['The scope ', 'says what']);
    expect(sent[0].path).toBe('/drafting/scope/chat');
  });

  it('shows Claude’s error as it is, and calls a reply that stops early incomplete', async () => {
    respond = streamed('{"type":"text","text":"Partly"}\n{"type":"error","message":"Claude is busy for this install right now. Try again in a minute."}\n');
    await expect(reply()).rejects.toThrow(new ChatError('Claude is busy for this install right now. Try again in a minute.'));

    respond = streamed('{"type":"text","text":"Partly"}\n');
    await expect(reply()).rejects.toThrow('The connection to Claude ended before the reply was complete. Try again.');
  });

  it('reads on past a line it doesn’t know, until done', async () => {
    respond = streamed('{"type":"text","text":"The scope "}\n{"type":"ping"}\n{"type":"text","text":"says what"}\n{"type":"done"}\n');
    expect(await reply()).toEqual(['The scope ', 'says what']);
  });

  it('stops reading when the Member closes the chat', async () => {
    const closed = new AbortController();
    const pieces: string[] = [];
    respond = () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"type":"text","text":"First"}\n'));
            // The rest never comes: the reply is still running when the chat closes.
          },
        }),
      );
    const reading = chatReply('scope', context, {
      onText: (text) => {
        pieces.push(text);
        closed.abort();
      },
      signal: closed.signal,
    });
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    expect(pieces).toEqual(['First']);
    expect(sent[0].init.signal).toBe(closed.signal);
  });

  it('sends what a question is, not how the web app prefills it', async () => {
    respond = streamed('{"type":"done"}\n');
    await reply();
    const body = JSON.parse(JSON.stringify(sent[0].init.body));
    expect(body.questions.map((question: { id: string }) => question.id)).toEqual(scope.questions.map((question) => question.id));
    expect(JSON.stringify(body)).not.toContain('prefill');
  });
});

describe('the answers of a finished chat', () => {
  it('come from the answers route, with the draft’s language, and stop when the chat closes', async () => {
    const closed = new AbortController();
    expect(await chatAnswers('scope', { ...context, language: 'de' }, closed.signal)).toEqual({ activities: 'We sell bikes online.' });
    expect(sent.at(-1)).toMatchObject({ path: '/drafting/scope/answers', init: { body: { language: 'de' } } });
    expect(sent.at(-1)!.init.signal).toBe(closed.signal);
  });
});

describe('a reply that failed', () => {
  const briefing = { role: 'assistant' as const, text: 'What does Acme do?' };

  it('hands the Member’s message back to change or send again, so the chat can go on', () => {
    expect(afterFailedReply([briefing, { role: 'user', text: 'We sell bikes online.' }])).toEqual({
      messages: [briefing],
      unsent: 'We sell bikes online.',
    });
  });

  it('leaves a conversation without a message waiting as it is', () => {
    expect(afterFailedReply([])).toEqual({ messages: [], unsent: '' });
    expect(afterFailedReply([briefing])).toEqual({ messages: [briefing], unsent: '' });
  });
});

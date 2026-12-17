import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { documentKind, type DocumentKindEntry } from '@isolator/document-kinds';
import { BadGatewayException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { parseBody } from '../validation';
import { answersSchema } from './answers-schema';
import { CLAUDE, type Claude } from './claude';
import { answersInput, chatInput, type ChatMessage } from './input';
import { answersInstructions, BRIEFING_TURN, chatInstructions, transcript } from './instructions';

/** One line of the chat's stream. */
export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** A checked chat request, ready to send. */
export interface ChatRequest {
  claude: Claude;
  params: BetaMessageStreamParams;
}

// If Claude declines, the API retries on a fallback model it picks itself, in the same request.
const FALLBACK: Pick<BetaMessageStreamParams, 'betas' | 'fallbacks'> = {
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
};

const REFUSED = 'Claude couldn’t answer that. Put it another way, or use Draft from records.';
const CUT_OFF = 'Claude’s reply was cut off. Try again.';
const NO_ANSWERS = 'Claude couldn’t give the answers this time. Try Finish again, or use Draft from records.';

/** Only the kind of a failure: its message can quote what Claude wrote, which is never logged. */
function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function messagesFor(messages: readonly ChatMessage[]) {
  // Earlier replies go back as text only. Claude's API allows leaving out every thinking block,
  // and the history stays append-only, so each turn reuses the cached start of the request.
  return [
    { role: 'user' as const, content: BRIEFING_TURN },
    ...messages.map(({ role, text }) => ({ role, content: text })),
  ];
}

@Injectable()
export class DraftingService {
  private readonly logger = new Logger(DraftingService.name);

  constructor(@Inject(CLAUDE) private readonly claude: Claude | null) {}

  /** Whether the install has a key, so drafting can offer the chat. */
  available(): boolean {
    return this.claude !== null;
  }

  /** Checks a chat request before anything is streamed, so a refusal is a plain HTTP error. */
  chatRequest(kindId: string, body: unknown): ChatRequest {
    const claude = this.requireClaude();
    const kind = this.kindOf(kindId);
    const input = parseBody(chatInput, body);
    return {
      claude,
      params: {
        ...FALLBACK,
        model: claude.model,
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        // Caches the instructions and records, and each turn's conversation after them.
        cache_control: { type: 'ephemeral' },
        system: chatInstructions({ kind, ...input }),
        messages: messagesFor(input.messages),
      },
    };
  }

  /** Claude's reply, piece by piece, ending in done or one plain error. */
  async *reply({ claude, params }: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
    try {
      const stream = claude.client.beta.messages.stream(params, { signal });
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield { type: 'text', text: event.delta.text };
        }
      }
      const { stop_reason } = await stream.finalMessage();
      if (stop_reason === 'refusal') yield { type: 'error', message: REFUSED };
      // A reply that ran out of room isn't a whole turn to answer.
      else if (stop_reason === 'max_tokens') yield { type: 'error', message: CUT_OFF };
      else yield { type: 'done' };
    } catch (error) {
      // The Member closed the chat: nobody is left to tell.
      if (signal.aborted) return;
      yield { type: 'error', message: this.explain(error) };
    }
  }

  /**
   * The answers the finished conversation settled, in the shape of the kind's questions. The
   * browser checks them against the records before the template writes the draft.
   */
  async answers(kindId: string, body: unknown, signal?: AbortSignal): Promise<{ answers: Record<string, unknown> }> {
    const claude = this.requireClaude();
    const kind = this.kindOf(kindId);
    const input = parseBody(answersInput, body);
    let message;
    try {
      message = await claude.client.beta.messages.parse({
        ...FALLBACK,
        model: claude.model,
        max_tokens: 16000,
        output_config: { effort: 'medium', format: betaZodOutputFormat(answersSchema(input.questions, input.answers)) },
        system: answersInstructions({ kind, ...input }, input.language),
        messages: [{ role: 'user', content: transcript(input.messages) }],
      }, { signal });
    } catch (error) {
      // The Member closed the chat: nobody is left to tell.
      if (signal?.aborted) throw new BadGatewayException(NO_ANSWERS);
      // Answers cut off or refused partway aren't the JSON asked for, so the SDK can't parse them.
      if (!(error instanceof Anthropic.APIError)) {
        this.logger.warn(`Claude's answers couldn't be read: ${nameOf(error)}`);
        throw new BadGatewayException(NO_ANSWERS);
      }
      throw new BadGatewayException(this.explain(error));
    }
    if (message.stop_reason === 'refusal' || !message.parsed_output) {
      throw new BadGatewayException(NO_ANSWERS);
    }
    return { answers: message.parsed_output };
  }

  private requireClaude(): Claude {
    if (!this.claude) throw new NotFoundException('Drafting with Claude isn’t set up on this install.');
    return this.claude;
  }

  private kindOf(id: string): DocumentKindEntry {
    const kind = documentKind(id);
    if (!kind) throw new NotFoundException('This kind of Document doesn’t exist.');
    return kind;
  }

  /** A plain sentence for the Member. The log gets the status, never what was sent. */
  private explain(error: unknown): string {
    if (!(error instanceof Anthropic.APIError)) {
      this.logger.error(`Asking Claude failed: ${nameOf(error)}`);
      return 'Something went wrong while asking Claude. Try again, or use Draft from records.';
    }
    // An error partway through a reply comes as an event in the stream, with a type but no status.
    this.logger.warn(
      `Claude refused a drafting request: ${error.status ?? error.type ?? 'no connection'}${error.requestID ? ` (request ${error.requestID})` : ''}`,
    );
    if (error instanceof Anthropic.APIConnectionError) {
      return 'Claude can’t be reached from this install right now. Try again later.';
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return 'Claude refused this install’s API key. Whoever runs the install needs to check ANTHROPIC_API_KEY.';
    }
    if (error instanceof Anthropic.NotFoundError) {
      return 'Claude doesn’t know the model or address this install is set to. Whoever runs the install needs to check ANTHROPIC_MODEL and ANTHROPIC_BASE_URL.';
    }
    if (error instanceof Anthropic.RateLimitError || error.type === 'rate_limit_error') {
      return 'Claude is busy for this install right now. Try again in a minute.';
    }
    if (error instanceof Anthropic.InternalServerError || error.type === 'overloaded_error' || error.type === 'api_error') {
      return 'Claude is overloaded right now. Try again in a minute.';
    }
    return 'Claude couldn’t take this request. Start the chat again, or use Draft from records.';
  }
}

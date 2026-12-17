import Anthropic from '@anthropic-ai/sdk';

// Drafting a Document in a chat sends that Document's records to Claude, through the install's
// own key, and only while a Member uses the chat. See docs/adr/0012 and
// spec/SPEC-document-drafts-chat.md.

type Env = Readonly<Record<string, string | undefined>>;

export const DEFAULT_MODEL = 'claude-opus-5-5';

export interface ClaudeConfig {
  apiKey: string;
  /** A gateway or proxy that speaks the Claude Messages API. Anthropic's own API when unset. */
  baseURL: string | undefined;
  /** A gateway may name the model differently. */
  model: string;
}

/** The install's Claude settings, or null while it has no key: then drafting has no chat. */
export function claudeConfig(env: Env): ClaudeConfig | null {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseURL: env.ANTHROPIC_BASE_URL?.trim() || undefined,
    model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
  };
}

export const CLAUDE = Symbol('CLAUDE');

/** What drafting needs: a client and the model to ask. Tests give a fake client. */
export interface Claude {
  client: Pick<Anthropic, 'beta' | 'baseURL'>;
  model: string;
}

export function createClaude(config: ClaudeConfig): Claude {
  return {
    // Off, whatever ANTHROPIC_LOG says: the SDK's debug lines hold the requests, records and all.
    client: new Anthropic({ apiKey: config.apiKey, baseURL: config.baseURL, logLevel: 'off' }),
    model: config.model,
  };
}

import { readFileSync } from 'node:fs';
import type { AgentConfig } from './isolator';
import { INSTALL_COMMAND } from './version';

export const CONFIG_PATH = '/etc/isowatch.json';

const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;

/** "https://isolator.example.com/" as "https://isolator.example.com". Throws if it isn't a web address. */
export function normalizeUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `“${value}” isn’t a web address. Give Isolator’s, such as https://isolator.example.com.`,
    );
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Isolator’s address must start with https://.');
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/** Checks an address and token, as given to install or read from the settings file. */
export function agentConfig(url: unknown, token: unknown): AgentConfig {
  if (typeof url !== 'string' || typeof token !== 'string') {
    throw new Error('Give Isolator’s address and the token from the asset’s page.');
  }
  if (!TOKEN.test(token)) {
    throw new Error('That isn’t a scan token. Copy it from the asset’s page in Isolator.');
  }
  return { url: normalizeUrl(url), token };
}

/** The token an earlier install saved for this address, if there is one. */
export function savedToken(url: string, path = CONFIG_PATH) {
  try {
    const saved = readConfig(path);
    return saved.url === url ? saved.token : null;
  } catch {
    return null;
  }
}

export function readConfig(path = CONFIG_PATH): AgentConfig {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new Error(
      `No settings in ${path}. Install isowatch first: ${INSTALL_COMMAND}`,
    );
  }
  const parsed = JSON.parse(text) as { url?: unknown; token?: unknown };
  return agentConfig(parsed.url, parsed.token);
}

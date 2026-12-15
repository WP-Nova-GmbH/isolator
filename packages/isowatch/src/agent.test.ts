import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { agentConfig, normalizeUrl, savedToken } from './config';
import {
  createDaemon,
  FAILED_SCAN_GAP,
  jitter,
  MIN_SCAN_GAP,
  REFUSED_WAIT,
  type DaemonDeps,
} from './daemon';
import { NODE_PATH, unitFile } from './install';
import { checkIn, sendReport, TokenRefused, type CheckIn } from './isolator';
import { INSTALL_COMMAND, VERSION } from './version';

const TOKEN = 'isc_0123456789abcdefghijklmnopqrstuv';
const config = { url: 'https://isolator.example.com', token: TOKEN };

function daemon(answers: (CheckIn | Error)[], start = 1_000_000) {
  let now = start;
  const lines: string[] = [];
  const deps: DaemonDeps = {
    checkIn: vi.fn(async () => {
      const answer = answers.shift();
      if (!answer) throw new Error('no more answers');
      if (answer instanceof Error) throw answer;
      return answer;
    }),
    scan: vi.fn(async () => 'Isolator took the scan of “web-01”: 0 of 10 checks failed.\n'),
    log: (line) => lines.push(line),
    now: () => now,
  };
  return {
    deps,
    lines,
    step: createDaemon(deps).step,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const due: CheckIn = { asset: 'web-01', scanDue: true, checkInSeconds: 60 };
const notDue: CheckIn = { ...due, scanDue: false };

describe('the agent loop', () => {
  it('scans when Isolator asks, and checks in again when Isolator says', async () => {
    const agent = daemon([notDue, due]);
    expect(await agent.step()).toBe(60_000);
    expect(agent.deps.scan).not.toHaveBeenCalled();
    expect(await agent.step()).toBe(60_000);
    expect(agent.deps.scan).toHaveBeenCalledTimes(1);
    expect(agent.lines).toEqual(['Isolator took the scan of “web-01”: 0 of 10 checks failed.']);
  });

  it('scans again at the next check-in when Isolator asks, but not more often', async () => {
    const agent = daemon([due, due, due]);
    await agent.step();
    agent.advance(MIN_SCAN_GAP - 1);
    await agent.step();
    expect(agent.deps.scan).toHaveBeenCalledTimes(1);
    agent.advance(1);
    await agent.step();
    expect(agent.deps.scan).toHaveBeenCalledTimes(2);
  });

  it('waits longer before trying a scan that failed', async () => {
    const agent = daemon([due, due, due]);
    vi.mocked(agent.deps.scan).mockRejectedValueOnce(new Error('timed out'));
    await agent.step();
    agent.advance(MIN_SCAN_GAP);
    await agent.step();
    expect(agent.deps.scan).toHaveBeenCalledTimes(1);
    agent.advance(FAILED_SCAN_GAP);
    await agent.step();
    expect(agent.deps.scan).toHaveBeenCalledTimes(2);
  });

  it('waits longer each time Isolator can’t be reached, and says when it is back', async () => {
    const agent = daemon([new Error('ECONNREFUSED'), new Error('ECONNREFUSED'), notDue]);
    expect(await agent.step()).toBe(30_000);
    expect(await agent.step()).toBe(60_000);
    expect(await agent.step()).toBe(60_000);
    expect(agent.lines.at(-1)).toBe('Reached Isolator again.');
  });

  it('waits an hour when Isolator refuses the token', async () => {
    const agent = daemon([new TokenRefused('Isolator doesn’t know this token.')]);
    expect(await agent.step()).toBe(REFUSED_WAIT);
    expect(agent.lines[0]).toContain('refused the token');
  });

  it('keeps running when a scan fails', async () => {
    const agent = daemon([due]);
    vi.mocked(agent.deps.scan).mockRejectedValueOnce(new Error('sh: not found'));
    expect(await agent.step()).toBe(60_000);
    expect(agent.lines).toEqual(['The scan failed: sh: not found']);
  });

  it('spreads check-ins by up to a tenth either way', () => {
    expect(jitter(60_000, () => 0)).toBe(54_000);
    expect(jitter(60_000, () => 1)).toBe(66_000);
  });
});

describe('talking to Isolator', () => {
  it('checks in with the token and its version', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(due), { status: 200 }));
    await expect(checkIn(config, fetch)).resolves.toEqual(due);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://isolator.example.com/api/server-scan/check-in');
    expect(init.headers).toMatchObject({ authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(String(init.body))).toEqual({ version: VERSION });
  });

  it('tells a refused token apart from other failures', async () => {
    const refused = async () =>
      new Response(JSON.stringify({ message: 'Isolator doesn’t know this token.' }), {
        status: 401,
      });
    await expect(sendReport(config, 'report', refused)).rejects.toBeInstanceOf(TokenRefused);
    const down = async () => new Response('Bad Gateway', { status: 502 });
    await expect(sendReport(config, 'report', down)).rejects.toThrow('Isolator answered 502');
  });
});

describe('settings', () => {
  it('takes Isolator’s address with or without a trailing slash', () => {
    expect(normalizeUrl('https://isolator.example.com/')).toBe('https://isolator.example.com');
    expect(normalizeUrl('https://example.com/isolator//')).toBe('https://example.com/isolator');
    expect(() => normalizeUrl('isolator.example.com')).toThrow('isn’t a web address');
    expect(() => normalizeUrl('ftp://isolator.example.com')).toThrow('https://');
  });

  it('refuses something that isn’t a scan token', () => {
    expect(agentConfig('https://isolator.example.com', TOKEN)).toEqual(config);
    expect(() => agentConfig('https://isolator.example.com', 'abc; rm -rf /')).toThrow(
      'isn’t a scan token',
    );
  });

  it('runs the service with a read-only file system', () => {
    const unit = unitFile('/usr/bin/node');
    expect(unit).toContain('ExecStart=/usr/bin/node /opt/isowatch/dist/cli.js run');
    expect(unit).toContain('ProtectSystem=strict');
  });

  it('runs the service with its own Node.js, which only root can change', () => {
    expect(NODE_PATH).toBe('/opt/isowatch/bin/node');
  });

  it('keeps the token out of the install command, and remembers it for the same address', () => {
    expect(INSTALL_COMMAND).toMatch(/ install <Isolator address>$/);
    const path = join(mkdtempSync(join(tmpdir(), 'isowatch-')), 'isowatch.json');
    expect(savedToken(config.url, path)).toBeNull();
    writeFileSync(path, JSON.stringify(config));
    expect(savedToken(config.url, path)).toBe(TOKEN);
    expect(savedToken('https://other.example.com', path)).toBeNull();
  });
});

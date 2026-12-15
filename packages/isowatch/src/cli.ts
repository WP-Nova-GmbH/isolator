#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { agentConfig, normalizeUrl, readConfig, savedToken } from './config';
import { createDaemon, jitter } from './daemon';
import { install, requireRoot, uninstall } from './install';
import { checkIn, sendReport, TokenRefused, type AgentConfig } from './isolator';
import { collect } from './scan';
import { INSTALL_COMMAND, VERSION } from './version';

const USAGE = `isowatch ${VERSION}: sends this server's scans to Isolator.

  ${INSTALL_COMMAND}
      Asks for the token, checks it, installs isowatch as a service and starts it. The token
      comes from the asset's page in Isolator, under Server scan. Run again to update: Enter
      keeps the token saved for the same address. Tools that set up servers can give the
      token as ISOLATOR_TOKEN instead.

  isowatch status      Checks in once and says which asset this server reports as.
  isowatch scan        Scans now and sends the scan.
  isowatch print       Shows what a scan sends, and sends nothing.
  isowatch run         Runs the agent in the foreground, as the service does.
  isowatch uninstall   Stops the service and removes isowatch.

A scan only reads: the operating system, installed packages and waiting updates, listening
ports, and the settings of the SSH server, firewall and clock. Run it as root, or some of
them can't be read.`;

const log = (line: string) => console.log(line);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The token, asked for rather than taken from the command line: sudo logs a command line, and
 * anyone on the server can see one while it runs. With no answer, it keeps the token an earlier
 * install saved for the same address, so running install again updates isowatch.
 */
function askToken(url: string): Promise<string> {
  const fromEnvironment = process.env.ISOLATOR_TOKEN;
  if (fromEnvironment) return Promise.resolve(fromEnvironment);
  const saved = savedToken(url);
  const prompt = saved
    ? 'Token from the server’s asset in Isolator (Enter keeps the saved one): '
    : 'Token from the server’s asset in Isolator: ';
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    let answered = false;
    lines.question(prompt, (answer) => {
      answered = true;
      lines.close();
      resolve(answer.trim() || saved || '');
    });
    // Nothing more to read, such as an empty pipe.
    lines.on('close', () => {
      if (!answered) resolve(saved ?? '');
    });
  });
}

async function scanAndSend(config: AgentConfig) {
  return sendReport(config, await collect());
}

async function run(config: AgentConfig) {
  log(`isowatch ${VERSION} reports to ${config.url}.`);
  const daemon = createDaemon({
    checkIn: () => checkIn(config),
    scan: () => scanAndSend(config),
    log,
    now: Date.now,
  });
  for (;;) await sleep(jitter(await daemon.step()));
}

async function main(args: string[]) {
  const [command, ...rest] = args;
  switch (command) {
    case 'install': {
      requireRoot(INSTALL_COMMAND);
      const [url, ...more] = rest;
      if (more.length > 0) {
        throw new Error(
          'Give only Isolator’s address: isowatch asks for the token, to keep it out of sudo’s log. The token you gave is in that log now, so make a new one on the asset’s page.',
        );
      }
      if (typeof url !== 'string') throw new Error(`Give Isolator’s address: ${INSTALL_COMMAND}`);
      const config = agentConfig(url, await askToken(normalizeUrl(url)));
      if (config.url.startsWith('http://')) {
        log('Warning: the address isn’t https://, so the token and scans travel unencrypted.');
      }
      const answer = await checkIn(config).catch((error: unknown) => {
        if (error instanceof TokenRefused) throw error;
        throw new Error(`Can’t reach Isolator at ${config.url}: ${(error as Error).message}`);
      });
      log(`Isolator knows this token: this server reports as “${answer.asset}”.`);
      install(config, log);
      return;
    }
    case 'status': {
      const config = readConfig();
      const answer = await checkIn(config);
      log(`Reports to ${config.url} as “${answer.asset}”.`);
      log(answer.scanDue ? 'A scan is due.' : 'No scan is due.');
      return;
    }
    case 'scan':
      log((await scanAndSend(readConfig())).trim());
      return;
    case 'print':
      process.stdout.write(await collect());
      return;
    case 'run':
      await run(readConfig());
      return;
    case 'uninstall':
      requireRoot('sudo isowatch uninstall');
      uninstall(log);
      return;
    case '--version':
    case '-v':
      log(VERSION);
      return;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      log(USAGE);
      return;
    default:
      throw new Error(`Unknown command “${command}”. Run isowatch --help.`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`isowatch: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

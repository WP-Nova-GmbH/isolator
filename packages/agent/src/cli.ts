#!/usr/bin/env node
import { agentConfig, readConfig } from './config';
import { createDaemon, jitter } from './daemon';
import { install, requireRoot, uninstall } from './install';
import { checkIn, sendReport, TokenRefused, type AgentConfig } from './isolator';
import { collect } from './scan';
import { VERSION } from './version';

const USAGE = `isolator-agent ${VERSION}: sends this server's scans to Isolator.

  sudo npx isolator-agent install <Isolator address> <token>
      Checks the token, installs the agent as a service and starts it. The token comes from
      the asset's page in Isolator, under Server scan. It can also be given as ISOLATOR_TOKEN.

  isolator-agent status      Checks in once and says which asset this server reports as.
  isolator-agent scan        Scans now and sends the scan.
  isolator-agent print       Shows what a scan sends, and sends nothing.
  isolator-agent run         Runs the agent in the foreground, as the service does.
  isolator-agent uninstall   Stops the service and removes the agent.

A scan only reads: the operating system, installed packages and waiting updates, listening
ports, and the settings of the SSH server, firewall and clock. Run it as root, or some of
them can't be read.`;

const log = (line: string) => console.log(line);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function scanAndSend(config: AgentConfig) {
  return sendReport(config, await collect());
}

async function run(config: AgentConfig) {
  log(`isolator-agent ${VERSION} reports to ${config.url}.`);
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
      requireRoot('install');
      const [url, token = process.env.ISOLATOR_TOKEN] = rest;
      const config = agentConfig(url, token);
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
      requireRoot('uninstall');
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
      throw new Error(`Unknown command “${command}”. Run isolator-agent --help.`);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`isolator-agent: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

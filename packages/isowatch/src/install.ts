import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CONFIG_PATH } from './config';
import type { AgentConfig } from './isolator';

/** Where install copies the agent, so it keeps running after npx clears its cache. */
export const INSTALL_DIR = '/opt/isowatch';
export const UNIT_PATH = '/etc/systemd/system/isowatch.service';
export const COMMAND_PATH = '/usr/local/bin/isowatch';
/**
 * The Node.js the service runs, copied next to the agent. The one that ran install can belong to
 * a user, such as with nvm, and a service running as root must never run a file a user can change.
 */
export const NODE_PATH = join(INSTALL_DIR, 'bin', 'node');
const SERVICE = 'isowatch.service';

const PACKAGE_DIR = resolve(__dirname, '..');

/**
 * The systemd service. It runs as root, because the SSH server's settings and the firewall can only
 * be read by root, but sees the file system read-only: a scan never changes anything.
 */
export function unitFile(node: string) {
  return `[Unit]
Description=isowatch: sends this server's scans to Isolator
Documentation=https://www.npmjs.com/package/@wp-nova/isowatch
Wants=network-online.target
After=network-online.target

[Service]
ExecStart=${node} ${INSTALL_DIR}/dist/cli.js run
Restart=always
RestartSec=30
ProtectSystem=strict
ProtectHome=read-only
PrivateTmp=yes
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
`;
}

function hasSystemd() {
  try {
    execFileSync('systemctl', ['--version'], { stdio: 'ignore' });
    return existsSync('/run/systemd/system');
  } catch {
    return false;
  }
}

function systemctl(...args: string[]) {
  execFileSync('systemctl', args, { stdio: 'inherit' });
}

/** Stops a command that needs root, and says how to run it as root. */
export function requireRoot(asRoot: string) {
  if (process.getuid?.() !== 0) {
    throw new Error(`This needs root. Run: ${asRoot}`);
  }
}

/** Copies the agent to INSTALL_DIR, saves the settings and starts the service. */
export function install(config: AgentConfig, log: (line: string) => void) {
  if (PACKAGE_DIR !== INSTALL_DIR) {
    rmSync(INSTALL_DIR, { recursive: true, force: true });
    cpSync(PACKAGE_DIR, INSTALL_DIR, {
      recursive: true,
      filter: (source) => !source.includes(`${PACKAGE_DIR}/node_modules`),
    });
  }
  // Run again from the installed copy, this already is the Node.js in NODE_PATH.
  if (resolve(process.execPath) !== NODE_PATH) {
    mkdirSync(dirname(NODE_PATH), { recursive: true, mode: 0o755 });
    copyFileSync(process.execPath, NODE_PATH);
  }
  chmodSync(NODE_PATH, 0o755);
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  chmodSync(CONFIG_PATH, 0o600);
  writeFileSync(
    COMMAND_PATH,
    `#!/bin/sh\nexec "${NODE_PATH}" "${join(INSTALL_DIR, 'dist', 'cli.js')}" "$@"\n`,
    { mode: 0o755 },
  );
  log(`Installed in ${INSTALL_DIR}, with its settings in ${CONFIG_PATH}.`);

  if (!hasSystemd()) {
    log('This server has no systemd, so isowatch won’t start by itself.');
    log(`Run “${COMMAND_PATH} run” with your service manager.`);
    return false;
  }
  writeFileSync(UNIT_PATH, unitFile(NODE_PATH), { mode: 0o644 });
  systemctl('daemon-reload');
  systemctl('enable', SERVICE);
  systemctl('restart', SERVICE);
  log('Started the isowatch service. It checks in every minute and scans once a day.');
  log('Follow it with: journalctl -u isowatch -f');
  return true;
}

/** Stops the service and removes everything install added. */
export function uninstall(log: (line: string) => void) {
  if (existsSync(UNIT_PATH)) {
    try {
      systemctl('disable', '--now', SERVICE);
    } catch {
      // Already stopped.
    }
    rmSync(UNIT_PATH, { force: true });
    systemctl('daemon-reload');
  }
  rmSync(COMMAND_PATH, { force: true });
  rmSync(CONFIG_PATH, { force: true });
  rmSync(INSTALL_DIR, { recursive: true, force: true });
  log('Removed isowatch. Isolator keeps the scans it already has.');
}

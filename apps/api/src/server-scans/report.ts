import { isIP } from 'node:net';
import { BadRequestException } from '@nestjs/common';

// Reads the report script.ts sends: raw command output in sections, each opened by a line
// "@@isolator <name>". What a server reports is never trusted: anything that doesn't parse is
// left out, and a section a server didn't send leaves its fact unknown (null).

export interface InstalledPackage {
  name: string;
  version: string;
}

export interface ListeningPort {
  protocol: 'tcp' | 'udp';
  /** As the server listens on it: 0.0.0.0 and :: are every address. */
  address: string;
  port: number;
  /** The program, when the scan ran as root. */
  process: string;
}

/** What one scan found on a server. Stored with the latest scan as JSON. */
export interface ServerFacts {
  scriptVersion: number;
  /** Whether the scan ran as root, without which some facts can't be read. */
  root: boolean;
  hostname: string;
  fqdn: string;
  os: { id: string; idLike: string[]; versionId: string; name: string } | null;
  kernel: string;
  architecture: string;
  /** When it last started, from its uptime. */
  bootedAt: string | null;
  addresses: string[];
  packageManager: 'dpkg' | 'rpm' | null;
  packages: InstalledPackage[];
  /** Packages with a security update waiting. Null when the package manager couldn't say. */
  securityUpdates: string[] | null;
  /** Updates of any kind waiting, where the package manager says. */
  pendingUpdates: number | null;
  /** When the package lists were last downloaded, where that is known. */
  packageListsAt: string | null;
  autoUpdates: { enabled: boolean; detail: string } | null;
  reboot: { required: boolean; detail: string } | null;
  /** `sshd -T` as key and value. Settings are null when the scan couldn't read them. */
  ssh: { installed: false } | { installed: true; settings: Record<string, string> | null };
  firewall: { active: boolean; detail: string } | null;
  listening: ListeningPort[] | null;
  timeSynchronized: boolean | null;
}

const MAX_PACKAGES = 20_000;

type Sections = Map<string, string[]>;

function readSections(text: string): { version: number; sections: Sections } {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const header = /^@@isolator-scan (\d+)$/.exec(lines[0]?.trim() ?? '');
  if (!header) {
    throw new BadRequestException('This is not a report from the Isolator scan script.');
  }
  const sections: Sections = new Map();
  let current: string[] | null = null;
  for (const line of lines.slice(1)) {
    const start = /^@@isolator ([a-z0-9-]+)$/.exec(line);
    if (start) {
      current = [];
      sections.set(start[1], current);
    } else if (current && line.trim() !== '') {
      current.push(line);
    }
  }
  return { version: Number(header[1]), sections };
}

/** KEY="value" lines, as in /etc/os-release. */
function keyValues(lines: string[]) {
  const values: Record<string, string> = {};
  for (const line of lines) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) values[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return values;
}

function readOs(lines: string[] | undefined): ServerFacts['os'] {
  if (!lines?.length) return null;
  const values = keyValues(lines);
  if (!values.ID) return null;
  return {
    id: values.ID.toLowerCase(),
    idLike: (values.ID_LIKE ?? '').toLowerCase().split(/\s+/).filter(Boolean),
    versionId: values.VERSION_ID ?? '',
    name:
      values.PRETTY_NAME || [values.NAME, values.VERSION].filter(Boolean).join(' ') || values.ID,
  };
}

function readAddresses(lines: string[] | undefined) {
  const addresses = new Set<string>();
  for (const line of lines ?? []) {
    // ip -o addr: "2: eth0    inet 10.0.0.5/24 brd … scope global eth0"
    const inet = /\binet6? ([0-9a-f.:]+)\//i.exec(line);
    if (inet) {
      addresses.add(inet[1]);
      continue;
    }
    // hostname -I: addresses separated by spaces.
    // isIP, not a regular expression: a server could send a word built to make one backtrack.
    for (const word of line.trim().split(/\s+/)) if (isIP(word)) addresses.add(word);
  }
  return [...addresses];
}

function readDpkg(lines: string[]) {
  const packages: InstalledPackage[] = [];
  for (const line of lines) {
    const [status, name, version] = line.split('\t');
    // "ii " is installed. Removed packages whose settings stay are "rc".
    if (status?.startsWith('ii') && name && version) packages.push({ name, version });
  }
  return packages;
}

function readRpm(lines: string[]) {
  const packages: InstalledPackage[] = [];
  for (const line of lines) {
    const [name, version] = line.split('\t');
    // The kernel's public keys show up as packages too.
    if (name && version && name !== 'gpg-pubkey') packages.push({ name, version });
  }
  return packages;
}

/** "Inst openssl [3.0.11-1~deb12u2] (3.0.13-1~deb12u1 Debian-Security:12/stable-security [amd64])" */
function readAptUpgrades(lines: string[]) {
  const security = new Set<string>();
  let pending = 0;
  for (const line of lines) {
    const match = /^Inst (\S+)(?: \[[^\]]*\])? \(([^)]*)\)/.exec(line);
    if (!match) continue;
    pending++;
    if (/-security\b|Debian-Security/i.test(match[2])) security.add(match[1]);
  }
  return { security: [...security], pending };
}

const NEVRA = /^(.+)-[^-]+-[^-]+\.(?:x86_64|aarch64|noarch|i686|s390x|ppc64le|armv7hl)$/;

/** "RHSA-2024:1234 Important/Sec. openssl-1:3.0.7-27.el9.x86_64", in dnf 4 and dnf 5 layouts. */
function readDnfSecurity(lines: string[]) {
  const exit = lines.find((line) => line.startsWith('isolator:exit '));
  if (!exit || exit !== 'isolator:exit 0') return null;
  const security = new Set<string>();
  for (const line of lines) {
    for (const word of line.trim().split(/\s+/)) {
      const match = NEVRA.exec(word);
      if (match) security.add(match[1]);
    }
  }
  return [...security];
}

function readAptPeriodic(lines: string[] | undefined, packages: InstalledPackage[]) {
  if (!lines) return null;
  const value = (key: string) =>
    new RegExp(`^APT::Periodic::${key} "(\\w+)"`).exec(
      lines.find((l) => l.includes(key)) ?? '',
    )?.[1];
  const installed = packages.some((pkg) => pkg.name.split(':')[0] === 'unattended-upgrades');
  const setting = value('Unattended-Upgrade');
  const on = setting !== undefined && setting !== '0' && setting !== 'false';
  if (installed && on)
    return { enabled: true, detail: 'unattended-upgrades installs updates daily.' };
  if (!installed) return { enabled: false, detail: 'unattended-upgrades isn’t installed.' };
  return { enabled: false, detail: 'unattended-upgrades is installed but switched off.' };
}

function readDnfAutomatic(lines: string[] | undefined) {
  if (!lines) return null;
  const enabled = (unit: string) => lines.some((line) => line === `${unit} enabled`);
  const applies = lines.some((line) => /^\s*apply_updates\s*=\s*(yes|true|1)\s*$/i.test(line));
  if (enabled('dnf-automatic-install.timer')) {
    return { enabled: true, detail: 'dnf-automatic-install.timer installs updates.' };
  }
  const timer = ['dnf-automatic.timer', 'dnf5-automatic.timer'].find(enabled);
  if (timer && applies) return { enabled: true, detail: `${timer} installs updates.` };
  if (timer)
    return { enabled: false, detail: `${timer} only downloads updates: apply_updates is off.` };
  return { enabled: false, detail: 'No dnf-automatic timer is enabled.' };
}

/** Compares versions such as 6.1.0-21-amd64 and 6.1.0-9-amd64 number by number. */
export function compareVersions(a: string, b: string) {
  const parts = (version: string) => version.split(/(\d+)/).filter(Boolean);
  const left = parts(a);
  const right = parts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i] ?? '';
    const y = right[i] ?? '';
    if (x === y) continue;
    const numbers = /^\d+$/.test(x) && /^\d+$/.test(y);
    return numbers ? Number(x) - Number(y) : x < y ? -1 : 1;
  }
  return 0;
}

function readReboot(lines: string[] | undefined): ServerFacts['reboot'] {
  if (!lines) return null;
  const packages = lines.filter((l) => l.startsWith('package ')).map((l) => l.slice(8).trim());
  if (lines.includes('flag required')) {
    return {
      required: true,
      detail: packages.length
        ? `Updates to ${listed(packages)} wait for a restart.`
        : 'The system says it needs a restart to finish updating.',
    };
  }
  const restarting = lines.find((l) => l.startsWith('needs-restarting '));
  if (restarting === 'needs-restarting 1') {
    return {
      required: true,
      detail: 'needs-restarting says updated core packages wait for a restart.',
    };
  }
  const running = lines
    .find((l) => l.startsWith('running '))
    ?.slice(8)
    .trim();
  const installed = lines
    .filter((l) => l.startsWith('installed ') && !l.includes('rescue'))
    .map((l) => l.slice(10).trim());
  if (running && installed.includes(running)) {
    const newest = installed.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    if (newest !== running) {
      return {
        required: true,
        detail: `It runs kernel ${running}, but ${newest} is installed.`,
      };
    }
    return { required: false, detail: `It runs the newest installed kernel, ${running}.` };
  }
  if (restarting === 'needs-restarting 0') {
    return { required: false, detail: 'needs-restarting says no restart is needed.' };
  }
  return null;
}

function readSsh(lines: string[] | undefined): ServerFacts['ssh'] | null {
  if (!lines) return null;
  if (lines.includes('isolator:missing')) return { installed: false };
  if (lines.includes('isolator:unreadable')) return { installed: true, settings: null };
  const settings: Record<string, string> = {};
  for (const line of lines) {
    const match = /^(\S+)\s+(.*)$/.exec(line.trim());
    // The first value wins, as in sshd itself.
    if (match && !(match[1].toLowerCase() in settings)) {
      settings[match[1].toLowerCase()] = match[2].trim().toLowerCase();
    }
  }
  return { installed: true, settings: Object.keys(settings).length ? settings : null };
}

/** True if an nftables chain on the input hook drops or rejects anything. */
function nftablesFilters(lines: string[]) {
  const chains = lines
    .join('\n')
    .split(/^\s*chain\s/m)
    .slice(1);
  return chains.some(
    (chain) =>
      /hook input\b/.test(chain) &&
      (/policy drop/.test(chain) ||
        chain
          .split('\n')
          .some((line) => !/\btype filter\b/.test(line) && /\b(drop|reject)\b/.test(line))),
  );
}

function readFirewall(sections: Sections, root: boolean): ServerFacts['firewall'] {
  const tools = sections.get('firewall') ?? [];
  if (tools.some((line) => /^ufw Status: active/i.test(line))) {
    return { active: true, detail: 'ufw is active.' };
  }
  if (tools.some((line) => /^firewalld running$/i.test(line))) {
    return { active: true, detail: 'firewalld is running.' };
  }
  const iptables = sections.get('iptables') ?? [];
  if (iptables.some((line) => /^-P INPUT (DROP|REJECT)/.test(line))) {
    return { active: true, detail: 'iptables drops incoming connections by default.' };
  }
  if (iptables.some((line) => /^-A INPUT .*-j (DROP|REJECT)\b/.test(line))) {
    return { active: true, detail: 'iptables rules drop some incoming connections.' };
  }
  const nftables = sections.get('nftables') ?? [];
  if (nftablesFilters(nftables)) {
    return { active: true, detail: 'nftables filters incoming connections.' };
  }
  // Without root, empty rules only mean they couldn't be read.
  if (!root) return null;
  const off = tools.map((line) => line.replace(/^(\w+) (Status: )?/, '$1 is ')).join(', ');
  return {
    active: false,
    detail: `No firewall filters incoming connections${off ? `: ${off}` : ''}.`,
  };
}

/** "0.0.0.0:22", "[::]:22", "*:22", "127.0.0.53%lo:53" */
function splitAddress(local: string) {
  const at = local.lastIndexOf(':');
  if (at < 0) return null;
  const port = Number(local.slice(at + 1));
  if (!Number.isInteger(port) || port <= 0) return null;
  const address =
    local
      .slice(0, at)
      .replace(/^\[|\]$/g, '')
      .replace(/%.*$/, '') || '*';
  return { address: address === '*' ? '0.0.0.0' : address, port };
}

function readListening(lines: string[] | undefined): ListeningPort[] | null {
  if (!lines?.length) return null;
  const ports: ListeningPort[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const words = line.trim().split(/\s+/);
    const protocol = /^(tcp|udp)/.exec(words[0] ?? '')?.[1] as
      | ListeningPort['protocol']
      | undefined;
    if (!protocol) continue;
    // ss: "tcp LISTEN 0 4096 0.0.0.0:22 0.0.0.0:* users:(("sshd",pid=1,fd=3))"
    // netstat: "tcp 0 0 0.0.0.0:22 0.0.0.0:* LISTEN 1/sshd"
    const ss = !/^\d+$/.test(words[1] ?? '');
    const local = splitAddress(ss ? (words[4] ?? '') : (words[3] ?? ''));
    if (!local) continue;
    const process = ss
      ? (/users:\(\("([^"]+)"/.exec(line)?.[1] ?? '')
      : (/^\d+\/(.+)$/.exec(words[words.length - 1] ?? '')?.[1] ?? '');
    const key = `${protocol} ${local.address} ${local.port}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ports.push({ protocol, ...local, process });
  }
  return ports.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));
}

function readTime(lines: string[] | undefined) {
  for (const line of lines ?? []) {
    const synchronized = /synchronized:\s*(yes|no)/i.exec(line);
    if (synchronized) return synchronized[1].toLowerCase() === 'yes';
    const leap = /^Leap status\s*:\s*(.*)$/i.exec(line);
    if (leap) return leap[1].trim().toLowerCase() === 'normal';
  }
  return null;
}

function epoch(lines: string[] | undefined) {
  const seconds = Number(lines?.[0]);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

/** "openssl, libssl3 and curl", or the first few and how many more. */
export function listed(names: string[], most = 5) {
  if (names.length <= 1) return names.join('');
  if (names.length > most) {
    return `${names.slice(0, most).join(', ')} and ${names.length - most} more`;
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Reads a report as the server sent it. `receivedAt` dates what the report counts from. */
export function parseReport(text: string, receivedAt: Date): ServerFacts {
  const { version, sections } = readSections(text);
  const one = (name: string) => sections.get(name)?.[0]?.trim() ?? '';
  const root = one('user') === '0';
  const [kernelName = '', kernel = '', architecture = ''] = one('uname').split(/\s+/);

  let packageManager: ServerFacts['packageManager'] = null;
  let packages: InstalledPackage[] = [];
  let securityUpdates: string[] | null = null;
  let pendingUpdates: number | null = null;
  let autoUpdates: ServerFacts['autoUpdates'] = null;
  if (sections.has('dpkg')) {
    packageManager = 'dpkg';
    packages = readDpkg(sections.get('dpkg')!);
    if (sections.has('apt-upgrades')) {
      const upgrades = readAptUpgrades(sections.get('apt-upgrades')!);
      securityUpdates = upgrades.security;
      pendingUpdates = upgrades.pending;
    }
    autoUpdates = readAptPeriodic(sections.get('apt-periodic'), packages);
  } else if (sections.has('rpm')) {
    packageManager = 'rpm';
    packages = readRpm(sections.get('rpm')!);
    securityUpdates = readDnfSecurity(sections.get('dnf-security') ?? []);
    autoUpdates = readDnfAutomatic(sections.get('dnf-automatic'));
  }
  packages = packages.slice(0, MAX_PACKAGES).sort((a, b) => a.name.localeCompare(b.name));

  const uptime = Number(one('uptime').split(/\s+/)[0]);

  return {
    scriptVersion: version,
    root,
    hostname: one('hostname'),
    fqdn: one('fqdn'),
    os: readOs(sections.get('os-release')),
    kernel: kernelName === 'Linux' || kernelName === '' ? kernel : `${kernelName} ${kernel}`,
    architecture,
    bootedAt:
      Number.isFinite(uptime) && uptime > 0
        ? new Date(receivedAt.getTime() - uptime * 1000).toISOString()
        : null,
    addresses: readAddresses(sections.get('addresses')),
    packageManager,
    packages,
    securityUpdates,
    pendingUpdates,
    packageListsAt: epoch(sections.get('apt-lists')),
    autoUpdates,
    reboot: readReboot(sections.get('reboot')),
    ssh: readSsh(sections.get('sshd')) ?? { installed: true, settings: null },
    firewall: readFirewall(sections, root),
    listening: readListening(sections.get('listening')),
    timeSynchronized: readTime(sections.get('time')),
  };
}

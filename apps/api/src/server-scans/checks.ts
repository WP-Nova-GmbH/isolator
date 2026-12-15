import { supportEnds } from './os-lifecycle';
import { listed, type ListeningPort, type ServerFacts } from './report';

// Each check is defined once, with an ID that never changes meaning, and links to the Annex A
// controls it says something about. A check that can't run is its own result, never a pass. See
// docs/scans.md. Titles and remedies are our own words.

export type FindingStatus = 'passed' | 'failed' | 'not_run';
export type Severity = 'high' | 'medium' | 'low';

export interface CheckResult {
  status: FindingStatus;
  detail: string;
}

export interface Check {
  id: string;
  /** What a passing server is like. */
  title: string;
  severity: Severity;
  /** Annex A references only, never the control text. */
  controls: string[];
  /** What to do when it fails. */
  remedy: string;
  run(facts: ServerFacts, receivedAt: Date): CheckResult;
}

const passed = (detail: string): CheckResult => ({ status: 'passed', detail });
const failed = (detail: string): CheckResult => ({ status: 'failed', detail });
const notRun = (detail: string): CheckResult => ({ status: 'not_run', detail });

const NEEDS_ROOT = 'The scan didn’t run as root, so it couldn’t read this.';
const DAY = 24 * 60 * 60 * 1000;

const databasePorts: Record<number, string> = {
  1433: 'SQL Server',
  3306: 'MySQL or MariaDB',
  5432: 'PostgreSQL',
  5984: 'CouchDB',
  6379: 'Redis',
  9042: 'Cassandra',
  9200: 'Elasticsearch or OpenSearch',
  11211: 'Memcached',
  27017: 'MongoDB',
};

const databaseProcesses: Record<string, string> = {
  postgres: 'PostgreSQL',
  mysqld: 'MySQL',
  mariadbd: 'MariaDB',
  'redis-server': 'Redis',
  mongod: 'MongoDB',
  memcached: 'Memcached',
};

const plaintextPorts: Record<string, string> = {
  'tcp 21': 'FTP',
  'tcp 23': 'Telnet',
  'tcp 512': 'rexec',
  'tcp 513': 'rlogin',
  'tcp 514': 'rsh',
  'udp 69': 'TFTP',
};

/** Reachable from other machines: anything but the loopback addresses. */
export function beyondThisServer(port: ListeningPort) {
  return !/^(127\.|::1$|::ffff:127\.)/.test(port.address);
}

function where(port: ListeningPort) {
  const address = port.address.includes(':') ? `[${port.address}]` : port.address;
  return `${address}:${port.port}`;
}

export const CHECKS: readonly Check[] = [
  {
    id: 'os-supported',
    title: 'The operating system still gets security updates',
    severity: 'high',
    controls: ['A.8.8'],
    remedy:
      'Upgrade to a release its vendor still supports, or buy extended support and note that on the asset.',
    run({ os }, receivedAt) {
      if (!os) return notRun('The server didn’t say which operating system it runs.');
      const ends = supportEnds(os);
      if (!ends)
        return notRun(`Isolator doesn’t know until when ${os.name} gets security updates.`);
      const end = new Date(`${ends}T23:59:59Z`);
      if (end < receivedAt)
        return failed(`${os.name} stopped getting security updates on ${ends}.`);
      const months = Math.floor((end.getTime() - receivedAt.getTime()) / (30 * DAY));
      return passed(
        months < 6
          ? `${os.name} gets security updates until ${ends}: plan the upgrade now.`
          : `${os.name} gets security updates until ${ends}.`,
      );
    },
  },
  {
    id: 'security-updates',
    title: 'No security updates are waiting',
    severity: 'high',
    controls: ['A.8.8'],
    remedy: 'Install the waiting updates, then turn on automatic updates so they don’t pile up.',
    run({ securityUpdates, pendingUpdates, packageListsAt, packageManager }, receivedAt) {
      if (!packageManager) return notRun('The server has neither dpkg nor rpm.');
      if (securityUpdates === null) {
        return notRun('The package manager couldn’t list the updates. Its cache may be missing.');
      }
      if (securityUpdates.length > 0) {
        const count = securityUpdates.length;
        return failed(
          `${count} ${count === 1 ? 'package has' : 'packages have'} a security update waiting: ${listed(securityUpdates)}.`,
        );
      }
      if (packageManager === 'dpkg') {
        if (!packageListsAt) {
          return notRun('The package lists were never downloaded, so waiting updates are unknown.');
        }
        if (receivedAt.getTime() - new Date(packageListsAt).getTime() > 7 * DAY) {
          return notRun(
            `The package lists were last downloaded on ${packageListsAt.slice(0, 10)}, so newer updates are unknown.`,
          );
        }
      }
      const others = pendingUpdates ?? 0;
      return passed(
        others > 0
          ? `No security updates are waiting, and ${others} other ${others === 1 ? 'update is' : 'updates are'}.`
          : 'No security updates are waiting.',
      );
    },
  },
  {
    id: 'automatic-updates',
    title: 'Updates install automatically',
    severity: 'medium',
    controls: ['A.8.8'],
    remedy:
      'Turn on unattended-upgrades on Debian and Ubuntu, or dnf-automatic with apply_updates on Red Hat and its rebuilds.',
    run({ autoUpdates, packageManager }) {
      if (!packageManager) return notRun('The server has neither dpkg nor rpm.');
      if (!autoUpdates) return notRun('The scan couldn’t read how updates are installed.');
      return autoUpdates.enabled ? passed(autoUpdates.detail) : failed(autoUpdates.detail);
    },
  },
  {
    id: 'restart-pending',
    title: 'No update waits for a restart',
    severity: 'medium',
    controls: ['A.8.8'],
    remedy:
      'Restart the server in its next maintenance window, so the updated kernel and libraries are the ones running.',
    run({ reboot }) {
      if (!reboot) return notRun('The scan couldn’t tell whether a restart is waiting.');
      return reboot.required ? failed(reboot.detail) : passed(reboot.detail);
    },
  },
  {
    id: 'ssh-root-login',
    title: 'SSH refuses root',
    severity: 'high',
    controls: ['A.8.2', 'A.8.5'],
    remedy:
      'Set PermitRootLogin no in the SSH server’s settings. People sign in as themselves and use sudo, so the logs show who did what.',
    run({ ssh }) {
      if (!ssh.installed) return passed('No SSH server is installed.');
      if (!ssh.settings) return notRun(NEEDS_ROOT);
      const value = ssh.settings.permitrootlogin;
      if (value === 'no') return passed('PermitRootLogin is no.');
      if (value === undefined) return notRun('The SSH server didn’t report PermitRootLogin.');
      return failed(
        value === 'prohibit-password' || value === 'without-password'
          ? `PermitRootLogin is ${value}: root can still sign in with a key.`
          : `PermitRootLogin is ${value}.`,
      );
    },
  },
  {
    id: 'ssh-password-login',
    title: 'SSH refuses passwords',
    severity: 'high',
    controls: ['A.8.5'],
    remedy:
      'Sign in with keys, then set PasswordAuthentication no and KbdInteractiveAuthentication no in the SSH server’s settings.',
    run({ ssh }) {
      if (!ssh.installed) return passed('No SSH server is installed.');
      if (!ssh.settings) return notRun(NEEDS_ROOT);
      const settings = ssh.settings;
      const open = [
        'passwordauthentication',
        'kbdinteractiveauthentication',
        'challengeresponseauthentication',
      ].filter((key) => settings[key] === 'yes');
      if (open.length === 0) return passed('SSH accepts keys only.');
      const names: Record<string, string> = {
        passwordauthentication: 'PasswordAuthentication',
        kbdinteractiveauthentication: 'KbdInteractiveAuthentication',
        challengeresponseauthentication: 'ChallengeResponseAuthentication',
      };
      return failed(
        `${listed(open.map((key) => names[key]))} ${open.length === 1 ? 'is' : 'are'} yes.`,
      );
    },
  },
  {
    id: 'host-firewall',
    title: 'A firewall filters incoming connections',
    severity: 'medium',
    controls: ['A.8.20'],
    remedy:
      'Turn on ufw or firewalld and allow only the ports the server is for. If a firewall in front of the server does this instead, note that on the asset.',
    run({ firewall }) {
      if (!firewall) return notRun(NEEDS_ROOT);
      return firewall.active ? passed(firewall.detail) : failed(firewall.detail);
    },
  },
  {
    id: 'exposed-databases',
    title: 'Databases listen only on this server',
    severity: 'high',
    controls: ['A.8.20'],
    remedy:
      'Bind each database to 127.0.0.1 or a private address only its clients reach, and keep the firewall closed for its port.',
    run({ listening }) {
      if (!listening) return notRun('The scan couldn’t list the listening ports.');
      const exposed = listening.filter(
        (port) =>
          port.protocol === 'tcp' &&
          beyondThisServer(port) &&
          (databasePorts[port.port] || databaseProcesses[port.process]),
      );
      if (exposed.length === 0) return passed('No database listens beyond this server.');
      return failed(
        `${listed(
          exposed.map(
            (port) =>
              `${databaseProcesses[port.process] ?? databasePorts[port.port]} on ${where(port)}`,
          ),
        )} ${exposed.length === 1 ? 'listens' : 'listen'} for other machines.`,
      );
    },
  },
  {
    id: 'plaintext-services',
    title: 'No unencrypted remote access',
    severity: 'high',
    controls: ['A.8.20', 'A.8.24'],
    remedy: 'Switch off FTP, Telnet, TFTP and the r-services. Use SSH and SFTP instead.',
    run({ listening }) {
      if (!listening) return notRun('The scan couldn’t list the listening ports.');
      const found = listening.filter(
        (port) => beyondThisServer(port) && plaintextPorts[`${port.protocol} ${port.port}`],
      );
      if (found.length === 0) return passed('No FTP, Telnet, TFTP or r-services listen.');
      return failed(
        `${listed(found.map((port) => `${plaintextPorts[`${port.protocol} ${port.port}`]} on ${where(port)}`))} ${found.length === 1 ? 'listens' : 'listen'} without encryption.`,
      );
    },
  },
  {
    id: 'time-sync',
    title: 'The clock is synchronized',
    severity: 'low',
    controls: ['A.8.17'],
    remedy:
      'Turn on systemd-timesyncd or chrony with your network’s time servers, so log times match across systems.',
    run({ timeSynchronized }) {
      if (timeSynchronized === null)
        return notRun('The server has neither timedatectl nor chrony.');
      return timeSynchronized
        ? passed('The clock is synchronized with a time server.')
        : failed('The clock isn’t synchronized with a time server.');
    },
  },
];

export const checksById = new Map(CHECKS.map((check) => [check.id, check]));

/** Every check's result for one scan. */
export function runChecks(facts: ServerFacts, receivedAt: Date) {
  return new Map(CHECKS.map((check) => [check.id, check.run(facts, receivedAt)]));
}

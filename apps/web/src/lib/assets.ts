import type { AuditEvent } from '@/lib/audit';

export type AssetType = 'information' | 'software' | 'hardware' | 'service' | 'people' | 'site';
export type AssetStatus = 'planned' | 'operational';
export type AssetValidation = 'unvalidated' | 'validated';
export type Classification = 'public' | 'internal' | 'confidential' | 'strictly_confidential';

export const assetTypeLabels: Record<AssetType, string> = {
  information: 'Information',
  software: 'Software',
  hardware: 'Hardware',
  service: 'Service',
  people: 'People',
  site: 'Site',
};

export const assetStatusLabels: Record<AssetStatus, string> = {
  planned: 'Planned',
  operational: 'Operational',
};

export const validationLabels: Record<AssetValidation, string> = {
  unvalidated: 'Not validated',
  validated: 'Validated',
};

export const classificationLabels: Record<Classification, string> = {
  public: 'Public',
  internal: 'Internal',
  confidential: 'Confidential',
  strictly_confidential: 'Strictly confidential',
};

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  status: AssetStatus;
  /** Null until someone has classified it. */
  classification: Classification | null;
  /** The business owner. Null while unassigned, as is the technical owner. */
  ownerId: string | null;
  ownerName: string | null;
  technicalOwnerId: string | null;
  technicalOwnerName: string | null;
  location: string;
  /** A server's IP address or hostname. Empty for anything that has none. */
  address: string;
  validation: AssetValidation;
  source: string;
  notes: string;
  retiredAt: string | null;
  retiredReason: string | null;
  /** Every Supplier it depends on, such as the cloud provider and the partner who runs it. */
  suppliers: { ref: string; name: string }[];
  risks: number;
  /** Null for an asset that was never set up for scans. */
  server: ServerSummary | null;
  /** Null for an asset that was never linked to a repository. */
  repository: RepositorySummary | null;
  /** What still needs doing, such as "No business owner" or "2 checks fail". */
  attention: string[];
}

/** What the register shows of a server's scans. */
export interface ServerSummary {
  /** When its current token was made. Null once its scans were stopped. */
  scanningSince: string | null;
  lastScanAt: string | null;
  os: string | null;
  failing: number;
  notRun: number;
}

/** What the register shows of a repository's scans. */
export interface RepositorySummary {
  /** "owner/name". */
  fullName: string | null;
  /** When it was linked. Null once it was unlinked. */
  linkedSince: string | null;
  lastScanAt: string | null;
  failing: number;
  notRun: number;
}

export type FindingStatus = 'passed' | 'failed' | 'not_run';
export type Severity = 'high' | 'medium' | 'low';

export const findingLabels = {
  failed: 'Failed',
  not_run: 'Couldn’t run',
  passed: 'Passed',
} as const satisfies Record<FindingStatus, string>;

export const severityLabels: Record<Severity, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

/** The latest result of one check on a server. */
export interface Finding {
  checkId: string;
  title: string;
  severity: Severity;
  controls: string[];
  remedy: string;
  status: FindingStatus;
  detail: string;
  failingSince: string | null;
  changedAt: string;
}

export interface ListeningPort {
  protocol: 'tcp' | 'udp';
  address: string;
  port: number;
  process: string;
}

/** Everything a server's latest scan reported. */
export interface ServerFacts {
  receivedAt: string;
  root: boolean;
  hostname: string;
  fqdn: string;
  os: { id: string; versionId: string; name: string } | null;
  kernel: string;
  architecture: string;
  bootedAt: string | null;
  addresses: string[];
  packageManager: 'dpkg' | 'rpm' | null;
  packages: { name: string; version: string }[];
  securityUpdates: string[] | null;
  pendingUpdates: number | null;
  listening: ListeningPort[] | null;
}

/** isowatch, the agent on a server, which checks in every minute. */
export interface Agent {
  version: string;
  lastSeenAt: string | null;
  /** Checked in within the last five minutes. */
  online: boolean;
}

export interface ServerScan {
  scanningSince: string | null;
  /** Null while scans come from the script, which doesn't check in. */
  agent: Agent | null;
  /** When a Member last asked for a scan now. */
  scanRequestedAt: string | null;
  scanCount: number;
  lastScan: ServerFacts | null;
  checks: Finding[];
}

export type VulnerabilitySeverity = 'critical' | 'high' | 'medium' | 'low';

export const vulnerabilityLabels = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
} as const satisfies Record<VulnerabilitySeverity, string>;

/** A dependency as GitHub's dependency graph lists it. */
export interface Dependency {
  /** As Dependabot names ecosystems: npm, pip, maven, rubygems, go, rust, actions, … */
  ecosystem: string;
  name: string;
  /** An exact version from a lock file, or a range from a manifest. */
  version: string;
}

/** An open Dependabot alert. */
export interface VulnerabilityAlert {
  number: number;
  ecosystem: string;
  package: string;
  manifestPath: string;
  severity: VulnerabilitySeverity;
  advisoryId: string;
  cveId: string | null;
  summary: string;
  vulnerableRange: string;
  patchedVersion: string | null;
  openedAt: string;
  url: string;
}

/** Everything a repository's latest scan read from GitHub. */
export interface RepositoryFacts {
  receivedAt: string;
  repository: {
    fullName: string;
    url: string;
    defaultBranch: string;
    private: boolean;
    archived: boolean;
    pushedAt: string | null;
  } | null;
  error: string | null;
  dependencies: Dependency[] | null;
  dependenciesError: string | null;
  alerts: VulnerabilityAlert[] | null;
  alertsOff: boolean;
  alertsError: string | null;
}

export interface RepositoryScan {
  /** Null while no repository is linked. */
  repository: {
    installationId: number;
    repositoryId: number;
    fullName: string;
    account: string;
    linkedAt: string;
    linkedByName: string;
  } | null;
  scanRequestedAt: string | null;
  /** Isolator is reading it from GitHub right now. */
  scanning: boolean;
  scanCount: number;
  lastScan: RepositoryFacts | null;
  checks: Finding[];
}

/** Ecosystems as people know them. */
export const ecosystemLabels: Record<string, string> = {
  actions: 'GitHub Actions',
  composer: 'Composer',
  erlang: 'Hex',
  go: 'Go',
  maven: 'Maven',
  npm: 'npm',
  nuget: 'NuGet',
  pip: 'Python',
  pub: 'Dart',
  rubygems: 'RubyGems',
  rust: 'Rust',
  swift: 'Swift',
};

/** The types a server can be recorded as, which offer a server scan. */
export const serverTypes: AssetType[] = ['hardware', 'service', 'software'];

export interface AssetDetail extends Omit<Asset, 'risks'> {
  deletable: boolean;
  risks: { ref: string; title: string }[];
  history: AuditEvent[];
}

/** The form fields in AssetFields, as the API takes them. */
export function assetPayload(form: FormData) {
  return {
    name: form.get('name'),
    type: form.get('type'),
    status: form.get('status'),
    classification: form.get('classification') || null,
    ownerId: form.get('ownerId') || null,
    technicalOwnerId: form.get('technicalOwnerId') || null,
    location: form.get('location'),
    address: form.get('address'),
    validation: form.get('validation'),
    source: form.get('source'),
    notes: form.get('notes'),
  };
}

/** A scan older than this, while the server should send one daily, is overdue. */
export const STALE_SCAN_DAYS = 3;

export type ScanState =
  | 'Checks fail'
  | 'Scan overdue'
  | 'Waiting for first scan'
  | 'Scans stopped'
  | 'Checks couldn’t run'
  | 'All pass';

/** Where a repository's scans stand, as for a server's. */
export function repositoryScanState(repository: RepositorySummary) {
  return scanState({ ...repository, scanningSince: repository.linkedSince });
}

/**
 * Where a server's scans stand, with a label that counts what fails. A check that couldn't run
 * never counts as passing (docs/scans.md, principle 6).
 */
export function scanState(
  server: Pick<ServerSummary, 'scanningSince' | 'lastScanAt' | 'failing' | 'notRun'>,
): { state: ScanState; label: string } {
  if (server.failing > 0) return { state: 'Checks fail', label: `${server.failing} failing` };
  if (!server.lastScanAt) {
    return { state: server.scanningSince ? 'Waiting for first scan' : 'Scans stopped', label: '' };
  }
  if (!server.scanningSince) return { state: 'Scans stopped', label: '' };
  const age = Date.now() - new Date(server.lastScanAt).getTime();
  if (age > STALE_SCAN_DAYS * 864e5) return { state: 'Scan overdue', label: '' };
  if (server.notRun > 0) {
    return { state: 'Checks couldn’t run', label: `${server.notRun} couldn’t run` };
  }
  return { state: 'All pass', label: '' };
}

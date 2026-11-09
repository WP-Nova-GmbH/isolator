// What one scan of a repository found, read from GitHub: the dependencies GitHub's dependency
// graph lists, with their versions, and the open Dependabot alerts on them. GitHub's answers are
// kept as facts; repository-scans/checks.ts judges them.

export type VulnerabilitySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface Dependency {
  /** As Dependabot names ecosystems: npm, pip, maven, rubygems, go, rust, actions, … */
  ecosystem: string;
  name: string;
  /** As GitHub lists it: an exact version from a lock file, or a range from a manifest. */
  version: string;
}

export interface VulnerabilityAlert {
  /** The alert's number in the repository. */
  number: number;
  ecosystem: string;
  package: string;
  /** The manifest or lock file the dependency comes from, such as "package-lock.json". */
  manifestPath: string;
  severity: VulnerabilitySeverity;
  /** The GitHub advisory, such as "GHSA-xxxx-xxxx-xxxx". */
  advisoryId: string;
  cveId: string | null;
  summary: string;
  /** Which versions are affected, such as "< 4.17.21". */
  vulnerableRange: string;
  /** The first version that fixes it. Null while there is none. */
  patchedVersion: string | null;
  /** When GitHub opened the alert. */
  openedAt: string;
  url: string;
}

export interface RepositoryFacts {
  /** Null when GitHub didn't let Isolator read the repository at all. */
  repository: {
    fullName: string;
    url: string;
    defaultBranch: string;
    private: boolean;
    archived: boolean;
    pushedAt: string | null;
  } | null;
  /** Why the repository couldn't be read. */
  error: string | null;
  /** Null when GitHub couldn't list them, with the reason in dependenciesError. */
  dependencies: Dependency[] | null;
  dependenciesError: string | null;
  /** Open alerts. Null when GitHub couldn't list them, with the reason in alertsError. */
  alerts: VulnerabilityAlert[] | null;
  /** Dependabot alerts are switched off for the repository. */
  alertsOff: boolean;
  alertsError: string | null;
}

/** The parts of an SPDX document from GitHub's dependency graph that a scan reads. */
interface SpdxDocument {
  packages?: {
    SPDXID?: string;
    name?: string;
    versionInfo?: string;
    externalRefs?: { referenceType?: string; referenceLocator?: string }[];
  }[];
  relationships?: {
    spdxElementId?: string;
    relationshipType?: string;
    relatedSpdxElement?: string;
  }[];
}

// Package URL types, as GitHub writes them, in Dependabot's names for the same ecosystems, so a
// dependency and its alerts match.
const ecosystems: Record<string, string> = {
  cargo: 'rust',
  composer: 'composer',
  gem: 'rubygems',
  githubactions: 'actions',
  golang: 'go',
  hex: 'erlang',
  maven: 'maven',
  npm: 'npm',
  nuget: 'nuget',
  pub: 'pub',
  pypi: 'pip',
  swift: 'swift',
};

/** Reads a package URL, such as "pkg:npm/%40types/node@22.1.0", into a dependency. */
export function parsePurl(purl: string): Dependency | null {
  const match = /^pkg:([a-z0-9.+-]+)\/([^@?#]+)(?:@([^?#]*))?/i.exec(purl);
  if (!match) return null;
  const type = match[1].toLowerCase();
  const parts = match[2].split('/').map(decodeURIComponent);
  const name =
    // Maven names a package by its group and artifact, as "group:artifact".
    type === 'maven' && parts.length > 1
      ? `${parts.slice(0, -1).join('.')}:${parts.at(-1)}`
      : parts.join('/');
  return {
    ecosystem: ecosystems[type] ?? type,
    name,
    version: match[3] ? decodeURIComponent(match[3]) : '',
  };
}

/**
 * The dependencies in an SPDX document from GitHub, without the repository itself, each name and
 * version once, sorted by ecosystem and name.
 */
export function parseSbom(document: unknown): Dependency[] {
  const spdx = ((document as { sbom?: unknown })?.sbom ?? document) as SpdxDocument;
  if (!Array.isArray(spdx?.packages))
    throw new Error('GitHub sent a dependency list Isolator can’t read.');
  // The document describes the repository; everything else in it is a dependency.
  const described = new Set(
    (spdx.relationships ?? [])
      .filter(
        (relation) =>
          relation.spdxElementId === 'SPDXRef-DOCUMENT' &&
          relation.relationshipType === 'DESCRIBES',
      )
      .map((relation) => relation.relatedSpdxElement),
  );
  const found = new Map<string, Dependency>();
  for (const pkg of spdx.packages) {
    if (pkg.SPDXID && described.has(pkg.SPDXID)) continue;
    const purl = pkg.externalRefs?.find((ref) => ref.referenceType === 'purl')?.referenceLocator;
    const parsed = purl ? parsePurl(purl) : null;
    const dependency = parsed ?? {
      ecosystem: '',
      name: pkg.name ?? '',
      version: '',
    };
    if (!dependency.version && pkg.versionInfo && pkg.versionInfo !== 'NOASSERTION') {
      dependency.version = pkg.versionInfo;
    }
    if (!dependency.name) continue;
    found.set(`${dependency.ecosystem} ${dependency.name} ${dependency.version}`, dependency);
  }
  return [...found.values()].sort(
    (a, b) => a.ecosystem.localeCompare(b.ecosystem) || a.name.localeCompare(b.name),
  );
}

/** One Dependabot alert, as GitHub's REST API returns it. Only the fields a scan reads. */
export interface GitHubAlert {
  number: number;
  html_url: string;
  created_at: string;
  dependency?: {
    package?: { ecosystem?: string; name?: string };
    manifest_path?: string;
  };
  security_advisory?: {
    ghsa_id?: string;
    cve_id?: string | null;
    summary?: string;
    severity?: string;
  };
  security_vulnerability?: {
    severity?: string;
    vulnerable_version_range?: string;
    first_patched_version?: { identifier?: string } | null;
  };
}

const severities: VulnerabilitySeverity[] = ['critical', 'high', 'medium', 'low'];

function severityOf(alert: GitHubAlert): VulnerabilitySeverity {
  const value = alert.security_vulnerability?.severity ?? alert.security_advisory?.severity;
  // GitHub has called medium "moderate" in places.
  if (value === 'moderate') return 'medium';
  return severities.includes(value as VulnerabilitySeverity)
    ? (value as VulnerabilitySeverity)
    : 'medium';
}

export function toAlert(alert: GitHubAlert): VulnerabilityAlert {
  return {
    number: alert.number,
    ecosystem: alert.dependency?.package?.ecosystem ?? '',
    package: alert.dependency?.package?.name ?? '',
    manifestPath: alert.dependency?.manifest_path ?? '',
    severity: severityOf(alert),
    advisoryId: alert.security_advisory?.ghsa_id ?? '',
    cveId: alert.security_advisory?.cve_id ?? null,
    summary: alert.security_advisory?.summary ?? '',
    vulnerableRange: alert.security_vulnerability?.vulnerable_version_range ?? '',
    patchedVersion: alert.security_vulnerability?.first_patched_version?.identifier ?? null,
    openedAt: alert.created_at,
    url: alert.html_url,
  };
}

/** Worst first, then the oldest. */
export function sortAlerts(alerts: VulnerabilityAlert[]) {
  return [...alerts].sort(
    (a, b) =>
      severities.indexOf(a.severity) - severities.indexOf(b.severity) ||
      a.openedAt.localeCompare(b.openedAt),
  );
}

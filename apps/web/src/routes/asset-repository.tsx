import { useEffect, useState } from 'react';
import { EllipsisIcon } from 'lucide-react';
import { Link, Outlet, useFetcher, useLocation, useOutletContext } from 'react-router';
import { columnHelper, DataTable, sortByOrder } from '@/components/data-table';
import { Fact, Facts } from '@/components/facts';
import { Field } from '@/components/field';
import { FormDialog, FormDialogBody, FormDialogFooter } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { SectionHeader } from '@/components/page-header';
import { StateBadge } from '@/components/state-badge';
import { TabNav } from '@/components/tab-nav';
import { dataCell, mainCell, NoValue } from '@/components/table-parts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/ui/native-select';
import { api, ApiError } from '@/lib/api';
import {
  ecosystemLabels,
  repositoryScanState,
  vulnerabilityLabels,
  type AssetDetail,
  type Dependency,
  type RepositoryFacts,
  type RepositoryScan,
  type VulnerabilityAlert,
  type VulnerabilitySeverity,
} from '@/lib/assets';
import { longDate } from '@/lib/dates';
import type { GitHubRepositoryOption } from '@/lib/github';
import { usePermissions } from '@/lib/members';
import { useFormFetcher } from '@/lib/use-form-fetcher';
import { ChecksTable, dateTime, useReloadWhile } from './asset-server';

interface RepositoryTabContext {
  scan: RepositoryScan;
  facts: RepositoryFacts;
}

const mono = 'font-mono text-[0.8125rem]';

/** The repository's tabs. The page can hold a server's tabs too, so these sit under /repository. */
function repositoryTabs(base: string, scan: RepositoryScan, facts: RepositoryFacts) {
  return [
    {
      to: `${base}/repository`,
      label: 'Checks',
      count: scan.checks.filter((check) => check.status === 'failed').length,
    },
    {
      to: `${base}/repository/vulnerabilities`,
      label: 'Vulnerabilities',
      count: facts.alerts?.length ?? 0,
    },
    {
      to: `${base}/repository/dependencies`,
      label: 'Dependencies',
      count: facts.dependencies?.length ?? 0,
    },
  ];
}

/** Asks Isolator to read the repository from GitHub again now. */
function ScanNowButton({ waiting }: { waiting: boolean }) {
  const fetcher = useFetcher();
  return (
    <fetcher.Form method="post">
      <Button
        type="submit"
        name="intent"
        value="repository-scan-now"
        variant="outline"
        disabled={waiting || fetcher.state !== 'idle'}
      >
        {waiting ? 'Scanning' : 'Scan now'}
      </Button>
    </fetcher.Form>
  );
}

/**
 * A software asset's source code: the GitHub repository it is linked to, what Isolator's latest
 * scan of it found, and tabs for its checks, vulnerabilities and dependencies.
 */
export function RepositorySection({
  asset,
  scan,
  locked,
}: {
  asset: AssetDetail;
  scan: RepositoryScan;
  locked: boolean;
}) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState<'link' | 'unlink' | null>(null);
  const close = () => setOpen(null);
  const linked = scan.repository;
  // A scan from before the current link is of another repository.
  const facts =
    scan.lastScan && (!linked || scan.lastScan.receivedAt >= linked.linkedAt)
      ? scan.lastScan
      : null;
  const waiting =
    linked !== null &&
    (scan.scanning ||
      !facts ||
      (scan.scanRequestedAt !== null && scan.scanRequestedAt > facts.receivedAt));
  useReloadWhile(waiting);

  const base = `/assets/${asset.id}`;
  const tabs = facts ? repositoryTabs(base, scan, facts) : [];
  const own = tabs.find((tab) => tab.to === pathname.replace(/\/$/, ''));
  const current = own ?? tabs[0];

  return (
    <section aria-label="Source code" className="flex flex-col gap-4">
      <SectionHeader title="Source code">
        {asset.repository && <RepositoryBadge asset={asset} />}
        {!locked &&
          (linked ? (
            <>
              <ScanNowButton waiting={waiting} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Repository settings"
                  >
                    <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setOpen('link')}>
                    Link another repository
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setOpen('unlink')}>
                    Unlink repository
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button type="button" variant="outline" onClick={() => setOpen('link')}>
              Link repository
            </Button>
          ))}
      </SectionHeader>

      {!linked && !facts && (
        <p className="text-muted-foreground">
          Not linked. Link the GitHub repository that holds this software’s source code. Isolator
          then lists the packages it depends on, with their versions, and checks every day whether
          GitHub knows of vulnerabilities in them.
        </p>
      )}
      {linked && !facts && (
        <p className="text-muted-foreground">
          Isolator is reading {linked.fullName} from GitHub. This takes up to a few minutes.
        </p>
      )}

      {facts && (
        <>
          {!linked && (
            <p className="text-muted-foreground">
              Unlinked. This is the last scan Isolator made of the repository.
            </p>
          )}
          {linked && waiting && (
            <p className="text-muted-foreground">
              Isolator is reading {linked.fullName} from GitHub again. This takes up to a few
              minutes.
            </p>
          )}
          <Facts>
            <Fact label="Repository">
              {facts.repository ? (
                <a
                  href={facts.repository.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`${mono} hover:underline`}
                >
                  {facts.repository.fullName}
                </a>
              ) : (
                <span className={mono}>{linked?.fullName}</span>
              )}
              {facts.repository?.archived && (
                <span className="text-muted-foreground"> · archived</span>
              )}
            </Fact>
            <Fact label="Default branch" empty="Unknown">
              {facts.repository && <span className={mono}>{facts.repository.defaultBranch}</span>}
            </Fact>
            <Fact label="Last scan">
              {dateTime(facts.receivedAt)}
              {scan.scanCount > 1 && (
                <span className="text-muted-foreground"> · {scan.scanCount} scans in all</span>
              )}
            </Fact>
            <Fact label="Last change on GitHub" empty="Unknown">
              {facts.repository?.pushedAt && longDate(facts.repository.pushedAt)}
            </Fact>
            {linked && (
              <Fact label="Linked by">
                {linked.linkedByName}, {longDate(linked.linkedAt)}
              </Fact>
            )}
          </Facts>
          {facts.error && <p className="text-muted-foreground">{facts.error}</p>}
          {tabs.length > 0 && (
            <div className="flex flex-col gap-4">
              <TabNav
                label="What the latest repository scan found"
                items={tabs.map((tab) => ({ ...tab, active: tab === current }))}
              />
              {own ? (
                <Outlet context={{ scan, facts } satisfies RepositoryTabContext} />
              ) : (
                <ChecksTable checks={scan.checks} prefix="repository-checks-" />
              )}
            </div>
          )}
        </>
      )}

      {open === 'link' && <LinkRepositoryDialog current={linked?.repositoryId} onClose={close} />}
      {open === 'unlink' && linked && (
        <UnlinkRepositoryDialog fullName={linked.fullName} onClose={close} />
      )}
    </section>
  );
}

function RepositoryBadge({ asset }: { asset: AssetDetail }) {
  const { state, label } = repositoryScanState(asset.repository!);
  return <StateBadge kind="scan" state={state} label={label || undefined} />;
}

type Loaded =
  | { state: 'loading' }
  | { state: 'loaded'; repositories: GitHubRepositoryOption[] }
  /** connectable: no GitHub account is connected yet, so an Administrator can fix it. */
  | { state: 'refused'; message: string; connectable: boolean };

/** Picks a repository the connected GitHub accounts let Isolator read. */
function LinkRepositoryDialog({ current, onClose }: { current?: number; onClose: () => void }) {
  const fetcher = useFormFetcher(onClose);
  const { canAdminister } = usePermissions();
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    api<GitHubRepositoryOption[]>('/github/repositories').then(
      (repositories) => setLoaded({ state: 'loaded', repositories }),
      (error: unknown) =>
        setLoaded({
          state: 'refused',
          message: error instanceof ApiError ? error.message : 'Isolator couldn’t reach GitHub.',
          connectable: error instanceof ApiError && error.status === 409,
        }),
    );
  }, []);

  const options =
    loaded.state === 'loaded'
      ? loaded.repositories.filter((repo) => repo.repositoryId !== current)
      : [];

  return (
    <FormDialog title="Link repository" size="md" onClose={onClose}>
      <fetcher.Form method="post" className="contents">
        <FormDialogBody>
          <FormError message={fetcher.data?.error} />
          <p>
            Isolator reads the repository through the Isolator app on GitHub, which can only read.
            It lists the dependencies and their versions, and the Dependabot alerts on them.
          </p>
          {loaded.state === 'loading' && (
            <p className="text-muted-foreground">Asking GitHub for your repositories…</p>
          )}
          {loaded.state === 'refused' && (
            <p className="text-muted-foreground">
              {loaded.message}{' '}
              {canAdminister && loaded.connectable && (
                <Link to="/members" className="text-foreground underline">
                  Connect GitHub
                </Link>
              )}
            </p>
          )}
          {loaded.state === 'loaded' && options.length === 0 && (
            <p className="text-muted-foreground">
              The connected GitHub accounts let Isolator read no other repository. Give the Isolator
              app access to more repositories on GitHub, under the account’s installed apps.
            </p>
          )}
          {options.length > 0 && (
            <Field label="Repository" htmlFor="repository">
              <NativeSelect id="repository" name="repository" required defaultValue="">
                <option value="" disabled>
                  Choose a repository
                </option>
                {options.map((repo) => (
                  <option
                    key={`${repo.installationId}:${repo.repositoryId}`}
                    value={`${repo.installationId}:${repo.repositoryId}`}
                  >
                    {repo.fullName}
                    {repo.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
        </FormDialogBody>
        <FormDialogFooter>
          <Button
            type="submit"
            name="intent"
            value="link-repository"
            disabled={options.length === 0 || fetcher.state !== 'idle'}
          >
            Link repository
          </Button>
        </FormDialogFooter>
      </fetcher.Form>
    </FormDialog>
  );
}

/** Isolator stops scanning the repository. Its scans so far stay on record. */
function UnlinkRepositoryDialog({ fullName, onClose }: { fullName: string; onClose: () => void }) {
  const fetcher = useFormFetcher(onClose);

  return (
    <FormDialog title="Unlink repository" onClose={onClose}>
      <fetcher.Form method="post" className="contents">
        <FormDialogBody>
          <FormError message={fetcher.data?.error} />
          <p>
            Isolator stops scanning {fullName}. The scans it already made stay on record, and so
            does what they found.
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button
            type="submit"
            name="intent"
            value="unlink-repository"
            variant="destructive"
            disabled={fetcher.state !== 'idle'}
          >
            Unlink repository
          </Button>
        </FormDialogFooter>
      </fetcher.Form>
    </FormDialog>
  );
}

/** The repository's Checks tab. */
export function RepositoryChecks() {
  const { scan } = useOutletContext<RepositoryTabContext>();
  return <ChecksTable checks={scan.checks} prefix="repository-checks-" />;
}

const severities = Object.keys(vulnerabilityLabels) as VulnerabilitySeverity[];

const alert = columnHelper<VulnerabilityAlert>();

const alertColumns = alert.columns([
  alert.accessor((row) => vulnerabilityLabels[row.severity], {
    id: 'severity',
    header: 'Severity',
    sortFn: sortByOrder(severities, (row) => row.severity),
    cell: ({ row }) => (
      <StateBadge kind="vulnerability" state={vulnerabilityLabels[row.original.severity]} />
    ),
  }),
  alert.accessor((row) => `${row.package} ${row.summary} ${row.advisoryId} ${row.cveId ?? ''}`, {
    id: 'vulnerability',
    header: 'Vulnerability',
    meta: { className: `${mainCell} min-w-72 whitespace-normal` },
    cell: ({ row: { original } }) => (
      <div className="flex flex-col gap-0.5">
        <span>
          <span className={`${mono} font-medium`}>{original.package}</span>
          <span className="text-muted-foreground">
            {' '}
            · {ecosystemLabels[original.ecosystem] ?? original.ecosystem} · {original.manifestPath}
          </span>
        </span>
        <span>{original.summary}</span>
        <a
          href={original.url}
          target="_blank"
          rel="noreferrer"
          className="text-muted-foreground hover:underline"
        >
          {[original.advisoryId, original.cveId].filter(Boolean).join(' · ')}
        </a>
      </div>
    ),
  }),
  alert.accessor('vulnerableRange', {
    header: 'Affected',
    meta: { className: `${mono} text-muted-foreground` },
  }),
  alert.accessor((row) => row.patchedVersion ?? undefined, {
    id: 'fix',
    header: 'Fixed in',
    meta: { className: mono },
    cell: ({ getValue }) => getValue() ?? <NoValue>No fix yet</NoValue>,
  }),
  alert.accessor((row) => row.openedAt.slice(0, 10), {
    id: 'opened',
    header: 'Open since',
    meta: { className: dataCell },
  }),
]);

/** Why the alerts couldn't be listed, or that none are open. */
function alertsEmptyText(facts: RepositoryFacts) {
  if (facts.error) return facts.error;
  if (facts.alertsOff) {
    return 'Dependabot alerts are off for this repository, so GitHub doesn’t say which dependencies are vulnerable. Turn them on under Code security in the repository’s settings.';
  }
  return facts.alertsError ?? 'No open vulnerabilities.';
}

/** The repository's open Dependabot alerts, worst first. */
export function RepositoryVulnerabilities() {
  const { facts } = useOutletContext<RepositoryTabContext>();
  return (
    <DataTable
      columns={alertColumns}
      data={facts.alerts ?? []}
      getRowId={(row) => String(row.number)}
      paramPrefix="vulnerabilities-"
      searchLabel="Search vulnerabilities"
      emptyText={alertsEmptyText(facts)}
    />
  );
}

interface DependencyRow extends Dependency {
  /** The worst open alert on it. */
  severity: VulnerabilitySeverity | null;
}

const dependency = columnHelper<DependencyRow>();

const dependencyColumns = dependency.columns([
  dependency.accessor('name', { header: 'Package', meta: { className: mono } }),
  dependency.accessor((row) => ecosystemLabels[row.ecosystem] ?? row.ecosystem, {
    id: 'ecosystem',
    header: 'Ecosystem',
  }),
  dependency.accessor('version', {
    header: 'Version',
    meta: { className: `${mono} text-muted-foreground` },
  }),
  dependency.accessor((row) => (row.severity ? vulnerabilityLabels[row.severity] : undefined), {
    id: 'vulnerable',
    header: 'Vulnerable',
    sortFn: sortByOrder(severities, (row) => row.severity),
    cell: ({ row }) =>
      row.original.severity ? (
        <StateBadge kind="vulnerability" state={vulnerabilityLabels[row.original.severity]} />
      ) : null,
  }),
]);

/** Every dependency GitHub lists, with the worst open alert on each. */
export function RepositoryDependencies() {
  const { facts } = useOutletContext<RepositoryTabContext>();
  const worst = new Map<string, VulnerabilitySeverity>();
  // Alerts come worst first, so the first one for a package is its worst.
  for (const open of facts.alerts ?? []) {
    const key = `${open.ecosystem} ${open.package.toLowerCase()}`;
    if (!worst.has(key)) worst.set(key, open.severity);
  }
  const rows = (facts.dependencies ?? []).map((row) => ({
    ...row,
    severity: worst.get(`${row.ecosystem} ${row.name.toLowerCase()}`) ?? null,
  }));
  return (
    <DataTable
      columns={dependencyColumns}
      data={rows}
      getRowId={(row) => `${row.ecosystem} ${row.name} ${row.version}`}
      paramPrefix="dependencies-"
      searchLabel="Search dependencies"
      emptyText={facts.error ?? facts.dependenciesError ?? 'GitHub lists no dependencies.'}
    />
  );
}

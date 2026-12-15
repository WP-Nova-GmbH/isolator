import { useEffect, useState } from 'react';
import { EllipsisIcon } from 'lucide-react';
import {
  Link,
  Outlet,
  useFetcher,
  useLocation,
  useOutletContext,
  useRevalidator,
} from 'react-router';
import { Fact, Facts } from '@/components/facts';
import { SectionHeader } from '@/components/page-header';
import { ScanSetupDialog, StopScansDialog } from '@/components/scan-dialogs';
import { StateBadge } from '@/components/state-badge';
import { TabNav } from '@/components/tab-nav';
import { columnHelper, DataTable, sortByOrder } from '@/components/data-table';
import { dataCell, mainCell, NoValue, Ref } from '@/components/table-parts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  type Agent,
  findingLabels,
  scanState,
  severityLabels,
  type AssetDetail,
  type Finding,
  type ListeningPort,
  type ServerFacts,
  type ServerScan,
} from '@/lib/assets';
import { longDate } from '@/lib/dates';

interface ServerTabContext {
  scan: ServerScan;
  facts: ServerFacts;
}

/** "5 Nov 2026, 20:00", in the reader's time zone. */
export function dateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/** How often the page looks for a scan someone asked for, and for how long. */
const POLL_MS = 5000;
const POLL_FOR_MS = 3 * 60 * 1000;

/** While a requested scan hasn't arrived, loads the page again every few seconds. */
export function useReloadWhile(waiting: boolean) {
  const { revalidate } = useRevalidator();
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > POLL_FOR_MS) clearInterval(timer);
      else void revalidate();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, revalidate]);
}

/** "isowatch 0.1.0, running", or when it was last seen. */
function agentLabel(agent: Agent) {
  if (agent.online) return `isowatch ${agent.version}, running`;
  return `isowatch ${agent.version}, last seen ${agent.lastSeenAt ? dateTime(agent.lastSeenAt) : 'never'}`;
}

/** Who sent the scans: the agent, the script, or nothing yet since a new token. */
function sender(scan: ServerScan, facts: ServerFacts) {
  if (scan.agent) return agentLabel(scan.agent);
  if (scan.scanningSince && facts.receivedAt < scan.scanningSince) {
    return 'Nothing yet with the new token';
  }
  return 'The scan script';
}

/** Asks the agent for a scan at its next check-in. */
function ScanNowButton({ waiting }: { waiting: boolean }) {
  const fetcher = useFetcher();
  return (
    <fetcher.Form method="post">
      <Button
        type="submit"
        name="intent"
        value="scan-now"
        variant="outline"
        disabled={waiting || fetcher.state !== 'idle'}
      >
        {waiting ? 'Scan requested' : 'Scan now'}
      </Button>
    </fetcher.Form>
  );
}

/**
 * An asset's server scan: what its latest scan found, and tabs for its checks, software and
 * ports. For an asset that isn't scanned, how to set it up.
 */
export function ServerSection({
  asset,
  scan,
  locked,
}: {
  asset: AssetDetail;
  scan: ServerScan;
  locked: boolean;
}) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState<'setup' | 'stop' | null>(null);
  const close = () => setOpen(null);
  const scanning = scan.scanningSince !== null;
  const facts = scan.lastScan;
  const waiting =
    scan.scanRequestedAt !== null && (!facts || scan.scanRequestedAt > facts.receivedAt);
  useReloadWhile(scanning && waiting);

  const base = `/assets/${asset.id}`;
  const tabs = facts
    ? [
        {
          to: base,
          label: 'Checks',
          count: scan.checks.filter((check) => check.status === 'failed').length,
        },
        { to: `${base}/software`, label: 'Software', count: facts.packages.length },
        { to: `${base}/ports`, label: 'Ports', count: facts.listening?.length ?? 0 },
      ]
    : [];
  // The page can also hold a repository's tabs. On one of those, this shows its first tab.
  const ownTab = tabs.find((tab) => tab.to === pathname.replace(/\/$/, ''));
  const current = ownTab ?? tabs[0];

  return (
    <section aria-label="Server scan" className="flex flex-col gap-4">
      <SectionHeader title="Server scan">
        {asset.server && <ScanBadge asset={asset} />}
        {!locked &&
          (scanning ? (
            <>
              {scan.agent && <ScanNowButton waiting={waiting} />}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="icon" aria-label="Scan settings">
                    <EllipsisIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setOpen('setup')}>New token</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setOpen('stop')}>Stop scans</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button type="button" variant="outline" onClick={() => setOpen('setup')}>
              Set up scan
            </Button>
          ))}
      </SectionHeader>

      {!facts && scanning && (
        <p className="text-muted-foreground">
          {scan.agent?.online
            ? 'The agent is running and sends its first scan within a minute.'
            : `Waiting for the first scan since ${longDate(scan.scanningSince!)}. Install the agent on the server with the command from Set up scan. Lost it? Make a new token.`}
        </p>
      )}
      {!facts && !scanning && (
        <p className="text-muted-foreground">
          Not scanned. Set up a scan to see this server’s operating system, installed software,
          waiting updates and open ports, and what isn’t well configured.
        </p>
      )}

      {facts && (
        <>
          {!scanning && (
            <p className="text-muted-foreground">
              Scans are stopped. This is the last scan the server sent.
            </p>
          )}
          {scanning && waiting && (
            <p className="text-muted-foreground">
              Scan requested at {dateTime(scan.scanRequestedAt!)}. The agent sends it at its next
              check-in, in about a minute.
            </p>
          )}
          <Facts>
            <Fact label="Last scan">
              {dateTime(facts.receivedAt)}
              {scan.scanCount > 1 && (
                <span className="text-muted-foreground"> · {scan.scanCount} scans in all</span>
              )}
            </Fact>
            <Fact label="Operating system" empty="Unknown">
              {facts.os?.name}
            </Fact>
            <Fact label="Kernel" empty="Unknown">
              {[facts.kernel, facts.architecture].filter(Boolean).join(' · ')}
            </Fact>
            <Fact label="Hostname" empty="Unknown">
              {facts.fqdn && facts.fqdn !== facts.hostname ? facts.fqdn : facts.hostname}
            </Fact>
            <Fact label="Addresses" empty="None reported">
              {facts.addresses.length > 0 && (
                <span className="font-mono text-[0.8125rem]">{facts.addresses.join(', ')}</span>
              )}
            </Fact>
            <Fact label="Running since" empty="Unknown">
              {facts.bootedAt && longDate(facts.bootedAt)}
            </Fact>
            {scanning && <Fact label="Sent by">{sender(scan, facts)}</Fact>}
          </Facts>
          {!facts.root && (
            <p className="text-muted-foreground">
              The scan didn’t run as root, so some checks couldn’t run. Install it with sudo.
            </p>
          )}
          <div className="flex flex-col gap-4">
            <TabNav
              label="What the latest scan found"
              items={tabs.map((tab) => ({ ...tab, active: tab === current }))}
            />
            {ownTab ? (
              <Outlet context={{ scan, facts } satisfies ServerTabContext} />
            ) : (
              <ChecksTable checks={scan.checks} />
            )}
          </div>
        </>
      )}

      {open === 'setup' && <ScanSetupDialog renewing={scanning} onClose={close} />}
      {open === 'stop' && <StopScansDialog onClose={close} />}
    </section>
  );
}

function ScanBadge({ asset }: { asset: AssetDetail }) {
  const { state, label } = scanState(asset.server!);
  return <StateBadge kind="scan" state={state} label={label || undefined} />;
}

const finding = columnHelper<Finding>();

/** A check that couldn't run keeps the date it started failing, but isn't failing now. */
const failingSince = (check: Finding) =>
  check.status === 'failed' ? check.failingSince?.slice(0, 10) : undefined;

/** Every check's latest result, what fails first. A server's or a repository's. */
export function ChecksTable({ checks, prefix = 'checks-' }: { checks: Finding[]; prefix?: string }) {
  return (
    <DataTable
      columns={findingColumns}
      data={checks}
      getRowId={(check) => check.checkId}
      paramPrefix={prefix}
      emptyText="No checks ran."
    />
  );
}

const findingColumns = finding.columns([
  finding.accessor((check) => findingLabels[check.status], {
    id: 'result',
    header: 'Result',
    sortFn: sortByOrder(Object.keys(findingLabels), (check) => check.status),
    cell: ({ row }) => <StateBadge kind="finding" state={findingLabels[row.original.status]} />,
  }),
  finding.accessor('title', {
    header: 'Check',
    meta: { className: `${mainCell} min-w-72 whitespace-normal` },
    cell: ({ row: { original: check } }) => (
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{check.title}</span>
        <span className="text-muted-foreground">{check.detail}</span>
        {check.status === 'failed' && <span>{check.remedy}</span>}
      </div>
    ),
  }),
  finding.accessor((check) => severityLabels[check.severity], {
    id: 'severity',
    header: 'Severity',
    sortFn: sortByOrder(Object.keys(severityLabels), (check) => check.severity),
  }),
  finding.accessor(failingSince, {
    id: 'since',
    header: 'Failing since',
    meta: { className: dataCell },
    cell: ({ getValue }) => getValue() ?? <NoValue>—</NoValue>,
  }),
  finding.accessor((check) => check.controls.join(' '), {
    id: 'controls',
    header: 'Controls',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="flex flex-wrap gap-x-2">
        {row.original.controls.map((ref) => (
          <Link key={ref} to={`/soa/${ref}`} className="hover:underline">
            <Ref>{ref}</Ref>
          </Link>
        ))}
      </span>
    ),
  }),
]);

/** The server's Checks tab. */
export function AssetChecks() {
  const { scan } = useOutletContext<ServerTabContext>();
  return <ChecksTable checks={scan.checks} />;
}

interface SoftwareRow {
  name: string;
  version: string;
  securityUpdate: boolean;
}

const software = columnHelper<SoftwareRow>();

const softwareColumns = software.columns([
  software.accessor('name', {
    header: 'Package',
    meta: { className: 'font-mono text-[0.8125rem]' },
  }),
  software.accessor('version', {
    header: 'Version',
    meta: { className: 'font-mono text-[0.8125rem] text-muted-foreground' },
  }),
  software.accessor((row) => (row.securityUpdate ? 'Security update waiting' : undefined), {
    id: 'update',
    header: 'Update',
    cell: ({ getValue }) =>
      getValue() ? <StateBadge kind="package" state="Security update waiting" /> : null,
  }),
]);

/** The installed packages, as the latest scan listed them. */
export function AssetSoftware() {
  const { facts } = useOutletContext<ServerTabContext>();
  const waiting = new Set(facts.securityUpdates ?? []);
  const rows = facts.packages.map((pkg) => ({
    ...pkg,
    // dpkg names packages of another architecture "name:arch"; apt names them without it.
    securityUpdate: waiting.has(pkg.name) || waiting.has(pkg.name.split(':')[0]),
  }));

  return (
    <DataTable
      columns={softwareColumns}
      data={rows}
      getRowId={(row) => row.name}
      paramPrefix="software-"
      searchLabel="Search packages"
      emptyText="The scan listed no packages."
    />
  );
}

/** Where a port can be reached from. */
function reach(port: ListeningPort) {
  if (port.address === '0.0.0.0') return 'Every IPv4 address';
  if (port.address === '::') return 'Every IPv6 address';
  if (/^(127\.|::1$)/.test(port.address)) return 'This server only';
  return port.address;
}

const portColumn = columnHelper<ListeningPort>();

const portColumns = portColumn.columns([
  portColumn.accessor('port', { header: 'Port', meta: { className: dataCell } }),
  portColumn.accessor((port) => port.protocol.toUpperCase(), {
    id: 'protocol',
    header: 'Protocol',
  }),
  portColumn.accessor(reach, {
    id: 'reach',
    header: 'Reachable on',
    cell: ({ getValue }) => (
      <span className={getValue().startsWith('Every') ? undefined : 'text-muted-foreground'}>
        {getValue()}
      </span>
    ),
  }),
  portColumn.accessor((port) => port.process || undefined, {
    id: 'process',
    header: 'Program',
    cell: ({ getValue }) => getValue() ?? <NoValue>Unknown</NoValue>,
  }),
]);

/** What the server listens on, as the latest scan saw it. */
export function AssetPorts() {
  const { facts } = useOutletContext<ServerTabContext>();
  return (
    <DataTable
      columns={portColumns}
      data={facts.listening ?? []}
      getRowId={(port) => `${port.protocol} ${port.address} ${port.port}`}
      paramPrefix="ports-"
      emptyText={
        facts.listening ? 'Nothing listens on this server.' : 'The scan couldn’t list the ports.'
      }
    />
  );
}

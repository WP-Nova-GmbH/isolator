import { useMemo } from 'react';
import { Link, useLoaderData, type ActionFunctionArgs } from 'react-router';
import { ImportButton } from '@/components/import-dialog';
import {
  ClearFilters,
  FilterSelect,
  useFilterValue,
  type FilterOption,
} from '@/components/list-filter';
import { PageHeader } from '@/components/page-header';
import { StatGrid, StatTile } from '@/components/stat-tile';
import { StateBadge } from '@/components/state-badge';
import { TabNav, useTabFilter } from '@/components/tab-nav';
import { columnHelper, DataTable, sortByOrder } from '@/components/data-table';
import { dataCell, mainCell, NoValue, noteCell, RecordLink } from '@/components/table-parts';
import { Button } from '@/components/ui/button';
import { UNASSIGNED, UNKNOWN } from '@/components/owner-select';
import { api } from '@/lib/api';
import {
  assetTypeLabels,
  classificationLabels,
  repositoryScanState,
  scanState,
  type Asset,
} from '@/lib/assets';
import { importAction } from '@/lib/imports';
import { useAppData, usePermissions } from '@/lib/members';

export async function assetsLoader() {
  const [assets, retired] = await Promise.all([
    api<Asset[]>('/assets'),
    api<Asset[]>('/assets?state=retired'),
  ]);
  return { assets, retired };
}

export async function assetsAction({ request }: ActionFunctionArgs) {
  return importAction('/assets', await request.formData());
}

const column = columnHelper<Asset>();

const nameColumn = column.accessor('name', {
  header: 'Asset',
  meta: { className: mainCell },
  cell: ({ row }) => (
    <>
      <RecordLink to={`/assets/${row.original.id}`}>{row.original.name}</RecordLink>
      <AssetNote asset={row.original} />
    </>
  ),
});

const typeColumn = column.accessor((asset) => assetTypeLabels[asset.type], {
  id: 'type',
  header: 'Type',
});

const ownerColumn = column.accessor((asset) => asset.ownerName ?? undefined, {
  id: 'owner',
  header: 'Business owner',
  cell: ({ getValue }) => getValue() ?? <NoValue>{UNASSIGNED}</NoValue>,
});

const columns = column.columns([
  nameColumn,
  typeColumn,
  column.accessor(
    (asset) => (asset.classification ? classificationLabels[asset.classification] : undefined),
    {
      id: 'classification',
      header: 'Classification',
      sortFn: sortByOrder(Object.keys(classificationLabels), (asset) => asset.classification),
      cell: ({ getValue }) => getValue() ?? <NoValue>{UNKNOWN}</NoValue>,
    },
  ),
  ownerColumn,
  column.accessor((asset) => asset.suppliers.map((supplier) => supplier.name).join(', ') || undefined, {
    id: 'suppliers',
    header: 'Suppliers',
    cell: ({ row }) =>
      row.original.suppliers.length > 0 ? (
        row.original.suppliers.map((supplier, index) => (
          <span key={supplier.ref}>
            {index > 0 && ', '}
            <RecordLink to={`/suppliers/${supplier.ref}`} className="font-normal">
              {supplier.name}
            </RecordLink>
          </span>
        ))
      ) : (
        <NoValue>None</NoValue>
      ),
  }),
  column.accessor('risks', {
    header: 'Open risks',
    enableGlobalFilter: false,
    meta: { className: dataCell },
  }),
]);

/** The Needs attention filter says what each asset needs in place of its Suppliers and risks. */
const attentionColumns = column.columns([
  nameColumn,
  column.accessor((asset) => asset.attention.join(' · '), {
    id: 'attention',
    header: 'Needs attention',
    enableSorting: false,
    meta: { className: 'min-w-60 whitespace-normal text-muted-foreground' },
    cell: ({ row }) => (
      // The dot trails each item, so a wrapped line starts with an item, not a dot.
      <ul className="flex flex-wrap gap-x-2 gap-y-0.5 [&>li:not(:last-child)]:after:ml-2 [&>li:not(:last-child)]:after:content-['·']">
        {row.original.attention.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    ),
  }),
  typeColumn,
  ownerColumn,
]);

/** The Servers filter shows what their scans found. */
const serverColumns = column.columns([
  // The address is part of the value, so the search finds a server by its IP address too.
  column.accessor((asset) => `${asset.name} ${asset.address}`.trim(), {
    id: 'name',
    header: 'Server',
    meta: { className: mainCell },
    cell: ({ row: { original: asset } }) => (
      <>
        <RecordLink to={`/assets/${asset.id}`}>{asset.name}</RecordLink>
        {asset.address && (
          <div className="font-mono text-xs text-muted-foreground">{asset.address}</div>
        )}
      </>
    ),
  }),
  column.accessor((asset) => asset.server?.os ?? undefined, {
    id: 'os',
    header: 'Operating system',
    cell: ({ getValue }) => getValue() ?? <NoValue>Not scanned</NoValue>,
  }),
  column.accessor((asset) => asset.server?.lastScanAt?.slice(0, 10), {
    id: 'scanned',
    header: 'Last scan',
    meta: { className: dataCell },
    cell: ({ getValue }) => getValue() ?? <NoValue>Never</NoValue>,
  }),
  column.accessor((asset) => asset.server?.failing, {
    id: 'checks',
    header: 'Checks',
    enableGlobalFilter: false,
    cell: ({ row: { original: asset } }) => {
      if (!asset.server) return <NoValue>Not set up</NoValue>;
      const { state, label } = scanState(asset.server);
      return <StateBadge kind="scan" state={state} label={label || undefined} />;
    },
  }),
  ownerColumn,
]);

/** The Repositories filter shows what Isolator found in each one's source code. */
const repositoryColumns = column.columns([
  // The repository is part of the value, so the search finds software by its repository too.
  column.accessor((asset) => `${asset.name} ${asset.repository?.fullName ?? ''}`.trim(), {
    id: 'name',
    header: 'Software',
    meta: { className: mainCell },
    cell: ({ row: { original: asset } }) => (
      <>
        <RecordLink to={`/assets/${asset.id}/repository`}>{asset.name}</RecordLink>
        {asset.repository?.fullName && (
          <div className="font-mono text-xs text-muted-foreground">
            {asset.repository.fullName}
          </div>
        )}
      </>
    ),
  }),
  column.accessor((asset) => asset.repository?.lastScanAt?.slice(0, 10), {
    id: 'scanned',
    header: 'Last scan',
    meta: { className: dataCell },
    cell: ({ getValue }) => getValue() ?? <NoValue>Never</NoValue>,
  }),
  column.accessor((asset) => asset.repository?.failing, {
    id: 'checks',
    header: 'Checks',
    enableGlobalFilter: false,
    cell: ({ row: { original: asset } }) => {
      const { state, label } = repositoryScanState(asset.repository!);
      return <StateBadge kind="scan" state={state} label={label || undefined} />;
    },
  }),
  ownerColumn,
]);

const retiredColumns = column.columns([
  column.accessor('name', {
    header: 'Asset',
    meta: { className: mainCell },
    cell: ({ row: { original: asset } }) => (
      <RecordLink to={`/assets/${asset.id}`}>{asset.name}</RecordLink>
    ),
  }),
  column.accessor((asset) => asset.ownerName ?? undefined, {
    id: 'owner',
    header: 'Owner',
    cell: ({ getValue }) => getValue() ?? <NoValue>{UNASSIGNED}</NoValue>,
  }),
  column.accessor((asset) => asset.retiredAt?.slice(0, 10), {
    id: 'retired',
    header: 'Retired',
    meta: { className: dataCell },
  }),
  column.accessor('retiredReason', { header: 'Why', meta: { className: noteCell } }),
]);

/** What still has to happen before the record can be relied on. */
function AssetNote({ asset }: { asset: Asset }) {
  const note = [
    asset.status === 'planned' && 'Planned',
    asset.validation === 'unvalidated' && 'Not validated',
  ].filter(Boolean);
  if (note.length === 0) return null;
  return <div className="text-xs text-muted-foreground">{note.join(' · ')}</div>;
}

/** A server is anything with an address, or that was ever set up for scans. */
const isServer = (asset: Asset) => asset.server !== null || asset.address !== '';

const UNASSIGNED_OWNER = 'unassigned';
const UNKNOWN_CLASSIFICATION = 'unknown';

const typeOptions: FilterOption[] = Object.entries(assetTypeLabels).map(([value, label]) => ({
  value,
  label,
}));

const classificationOptions: FilterOption[] = [
  ...Object.entries(classificationLabels).map(([value, label]) => ({ value, label })),
  { value: UNKNOWN_CLASSIFICATION, label: UNKNOWN },
];

/** Everyone who owns an asset in the register, by name, and Unassigned. */
function ownerOptions(assets: Asset[]): FilterOption[] {
  const owners = new Map<string, string>();
  for (const asset of assets) {
    if (asset.ownerId && asset.ownerName) owners.set(asset.ownerId, asset.ownerName);
  }
  return [
    ...[...owners]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    { value: UNASSIGNED_OWNER, label: UNASSIGNED },
  ];
}

const emptyTexts: Record<string, string> = {
  all: 'No assets yet. Add the first one.',
  attention: 'Every asset is in order.',
  servers: 'No servers yet. Give an asset an IP address or hostname, or set up its scan.',
  repositories: 'No software is linked to a repository yet. Link one on a software asset’s page.',
};

export function Assets() {
  const { canEdit } = usePermissions();
  const { assets, retired } = useLoaderData<typeof assetsLoader>();
  const { me } = useAppData();

  const owners = useMemo(() => ownerOptions(assets), [assets]);
  const type = useFilterValue('type', typeOptions);
  const classification = useFilterValue('classification', classificationOptions);
  const owner = useFilterValue('owner', owners);

  // The selects narrow the register first; the tabs and their counts then split what is left.
  const { filtered, needsAttention, servers, repositories } = useMemo(() => {
    const filtered = assets.filter(
      (asset) =>
        (!type || asset.type === type) &&
        (!classification ||
          (asset.classification ?? UNKNOWN_CLASSIFICATION) === classification) &&
        (!owner || (asset.ownerId ?? UNASSIGNED_OWNER) === owner),
    );
    return {
      filtered,
      needsAttention: filtered.filter((asset) => asset.attention.length > 0),
      servers: filtered.filter(isServer),
      repositories: filtered.filter((asset) => asset.repository !== null),
    };
  }, [assets, type, classification, owner]);

  const { value, items } = useTabFilter([
    { value: 'all', label: 'All', count: filtered.length },
    { value: 'attention', label: 'Needs attention', count: needsAttention.length },
    { value: 'servers', label: 'Servers', count: servers.length },
    { value: 'repositories', label: 'Repositories', count: repositories.length },
  ]);
  const [shown, shownColumns] =
    value === 'attention'
      ? [needsAttention, attentionColumns]
      : value === 'servers'
        ? [servers, serverColumns]
        : value === 'repositories'
          ? [repositories, repositoryColumns]
          : [filtered, columns];

  const scanned = assets.filter((asset) => asset.server?.lastScanAt);
  const failing = scanned.filter((asset) => asset.server!.failing > 0);

  return (
    <>
      <PageHeader
        title="Assets"
        description={`What ${me.organizationName} needs to protect, who owns it, and which Suppliers it depends on.`}
        actions={
          canEdit && (
            <>
              <ImportButton
                records="assets"
                path="/assets"
                refColumn="ID"
                note="Import your Suppliers first, so the Suppliers column can name them."
              />
              <Button asChild>
                <Link to="/assets/new">Add asset</Link>
              </Button>
            </>
          )
        }
      />

      <StatGrid label="Asset summary">
        <StatTile
          value={assets.filter((asset) => asset.attention.length > 0).length}
          label={`of ${assets.length} assets need attention`}
        />
        <StatTile value={scanned.length} label="servers send scans" />
        <StatTile value={failing.length} label="servers with failing checks" />
      </StatGrid>

      <section aria-label="Asset register" className="flex flex-col gap-3">
        <h2>Register</h2>
        <DataTable
          columns={shownColumns}
          data={shown}
          getRowId={(asset) => asset.id}
          filters={
            <>
              <TabNav label="Asset register filter" items={items} />
              <FilterSelect
                name="type"
                label="Type"
                allLabel="All types"
                options={typeOptions}
              />
              <FilterSelect
                name="classification"
                label="Classification"
                allLabel="All classifications"
                options={classificationOptions}
              />
              <FilterSelect
                name="owner"
                label="Business owner"
                allLabel="All business owners"
                options={owners}
              />
              <ClearFilters />
            </>
          }
          searchLabel="Search assets"
          emptyText={
            type || classification || owner
              ? 'No asset matches these filters.'
              : (emptyTexts[value] ?? emptyTexts.all)
          }
        />
      </section>

      {retired.length > 0 && (
        <section aria-label="Retired assets" className="flex flex-col gap-3">
          <h2>Retired assets</h2>
          <DataTable
            columns={retiredColumns}
            data={retired}
            getRowId={(asset) => asset.id}
            paramPrefix="retired-"
            emptyText="No retired assets."
          />
        </section>
      )}
    </>
  );
}

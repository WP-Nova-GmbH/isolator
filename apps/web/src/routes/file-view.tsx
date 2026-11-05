import type { ReactNode } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { DownloadButton } from '@/components/file-link';
import { FileViewer } from '@/components/file-viewer';
import { PageHeader } from '@/components/page-header';
import { Ref } from '@/components/table-parts';
import { api } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { formatSize, type FileDetails } from '@/lib/files';

export function fileViewLoader({ params }: LoaderFunctionArgs) {
  return api<FileDetails>(`/files/${params.id}/details`);
}

/** Where the file sits: above the title, and the way back to its record. */
function context({ belongsTo }: FileDetails): {
  eyebrow?: ReactNode;
  back?: { to: string; label: string };
} {
  switch (belongsTo?.kind) {
    case 'evidence':
      return {
        eyebrow: (
          <div className="text-muted-foreground">
            Evidence for <Ref>{belongsTo.ref}</Ref>
          </div>
        ),
        back: { to: `/soa/${belongsTo.ref}`, label: `${belongsTo.ref} ${belongsTo.entryTitle}` },
      };
    case 'document':
      return {
        eyebrow: <div className="text-muted-foreground">File of version {belongsTo.version}</div>,
        back: { to: `/documents/${belongsTo.documentId}`, label: belongsTo.title },
      };
    case 'supplier':
      return {
        eyebrow: (
          <div className="text-muted-foreground">
            Supplier file for <Ref>{belongsTo.ref}</Ref>
          </div>
        ),
        back: { to: `/suppliers/${belongsTo.ref}`, label: `${belongsTo.ref} ${belongsTo.supplierName}` },
      };
    default:
      return {};
  }
}

/** An upload, shown in the page so nobody has to download it to read it. */
export function FileView() {
  const file = useLoaderData<typeof fileViewLoader>();
  const added = `added on ${longDate(file.uploadedAt)}${file.uploadedBy ? ` by ${file.uploadedBy}` : ''}`;

  return (
    <>
      <PageHeader
        {...context(file)}
        title={file.belongsTo?.title ?? file.name}
        description={`${file.name}, ${formatSize(file.size)}, ${added}.`}
        actions={<DownloadButton file={file} />}
      />
      <FileViewer key={file.id} file={file} />
    </>
  );
}

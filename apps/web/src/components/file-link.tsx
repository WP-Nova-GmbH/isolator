import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { downloadFile, formatSize, type StoredFile } from '@/lib/files';

/** Downloads an upload, and keeps the reason it couldn't for the button to show. */
function useDownload(file: StoredFile) {
  const [error, setError] = useState<string | null>(null);
  const download = () => {
    setError(null);
    downloadFile(file).catch((failure: unknown) =>
      setError(failure instanceof ApiError ? failure.message : 'The download failed.'),
    );
  };
  return { download, error };
}

function DownloadError({ error }: { error: string | null }) {
  return error && <p className="text-xs text-danger-foreground">{error}</p>;
}

/** The Download button on the file viewer. */
export function DownloadButton({ file }: { file: StoredFile }) {
  const { download, error } = useDownload(file);

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="outline" onClick={download}>
        <DownloadIcon />
        Download
      </Button>
      <DownloadError error={error} />
    </div>
  );
}

/** An upload in a list: its name opens it in the viewer, the icon downloads it. */
export function FileLink({ file }: { file: StoredFile }) {
  const { download, error } = useDownload(file);

  return (
    <>
      <span className="inline-flex flex-wrap items-center gap-x-1">
        <Link to={`/files/${file.id}`} className="text-link hover:underline">
          {file.name}
        </Link>
        <span className="text-muted-foreground tabular-nums">({formatSize(file.size)})</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Download ${file.name}`}
          onClick={download}
        >
          <DownloadIcon />
        </Button>
      </span>
      <DownloadError error={error} />
    </>
  );
}

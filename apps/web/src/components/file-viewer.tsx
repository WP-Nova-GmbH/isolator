import { FileIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { fileContent, mightPreview, previewOf, type FileDetails, type Preview } from '@/lib/files';

type Shown =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | { state: 'unviewable' }
  | { state: 'shown'; preview: Preview; url: string | null };

const frame = 'h-[75svh] min-h-96 w-full rounded-md border';

/**
 * Shows an upload in the page: PDFs in the browser's own viewer, images, and text. Anything
 * else says to download it. The bytes come through the API, so the page holds them as a Blob.
 */
export function FileViewer({ file }: { file: FileDetails }) {
  const viewable = mightPreview(file);
  const [shown, setShown] = useState<Shown>({ state: 'loading' });

  useEffect(() => {
    if (!viewable) return;
    let current = true;
    let url: string | null = null;
    setShown({ state: 'loading' });
    fileContent(file.id).then(
      (bytes) => {
        if (!current) return;
        const preview = previewOf(bytes);
        if (!preview) return setShown({ state: 'unviewable' });
        if (preview.kind !== 'text') {
          url = URL.createObjectURL(new Blob([bytes], { type: preview.type }));
        }
        setShown({ state: 'shown', preview, url });
      },
      (error: unknown) => {
        if (!current) return;
        const message = error instanceof ApiError ? error.message : 'Check your connection.';
        setShown({ state: 'failed', message });
      },
    );
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.id, viewable]);

  if (!viewable || shown.state === 'unviewable') {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border px-6 py-16 text-center text-muted-foreground">
        <FileIcon className="size-6" />
        <p>Isolator shows PDFs, images and text here. Download this file to open it.</p>
      </div>
    );
  }
  if (shown.state === 'loading') return <Skeleton className={frame} aria-label="Loading the file" />;
  if (shown.state === 'failed') {
    return (
      <Alert variant="destructive">
        <AlertTitle>The file didn’t load</AlertTitle>
        <AlertDescription>{shown.message}</AlertDescription>
      </Alert>
    );
  }

  const { preview, url } = shown;
  if (preview.kind === 'text') {
    return (
      <pre className="max-h-[75svh] overflow-auto rounded-md border bg-surface-sunken p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
        {preview.text}
      </pre>
    );
  }
  if (preview.kind === 'image') {
    return (
      <div className="flex justify-center rounded-md border bg-surface-sunken p-4">
        <img src={url!} alt={file.name} className="max-h-[75svh] max-w-full object-contain" />
      </div>
    );
  }
  return <iframe src={url!} title={file.name} className={frame} />;
}

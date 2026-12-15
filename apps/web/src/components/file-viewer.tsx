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
  | { state: 'shown'; preview: Preview; bytes: ArrayBuffer; url: string | null };

const frame = 'h-[75svh] min-h-96 w-full rounded-md border';

/** The empty page a Word file is laid out in. */
const WORD_PAGE = '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0"></body></html>';

function Unviewable() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border px-6 py-16 text-center text-muted-foreground">
      <FileIcon className="size-6" />
      <p>Isolator shows PDFs, Word files, images and text here. Download this file to open it.</p>
    </div>
  );
}

/**
 * A Word file, laid out by docx-preview in a sandboxed frame. The frame shares the page's origin
 * so it can be filled from here, but may run nothing: a link in the file such as `javascript:`
 * does nothing, and the file's styles stay inside it.
 */
function WordFile({ bytes, title }: { bytes: ArrayBuffer; title: string }) {
  const [failed, setFailed] = useState(false);

  async function render(target: HTMLIFrameElement) {
    const page = target.contentDocument;
    if (!page) return;
    // The frame can't see the app's tokens, so it gets the sunken colour of the current theme.
    const sunken = getComputedStyle(document.documentElement).getPropertyValue('--surface-sunken');
    page.body.style.background = sunken;
    const { renderAsync } = await import('docx-preview');
    await renderAsync(bytes, page.body, page.head, {
      // Embedded fonts would load from blob: URLs, which the Content-Security-Policy refuses.
      ignoreFonts: true,
      // HTML pasted into the document as it is. Never shown.
      renderAltChunks: false,
      // Images as data: URLs, so nothing is left to revoke.
      useBase64URL: true,
    });
    const wrapper = page.querySelector<HTMLElement>('.docx-wrapper');
    if (wrapper) wrapper.style.background = 'transparent';
  }

  if (failed) return <Unviewable />;
  return (
    <iframe
      title={title}
      sandbox="allow-same-origin"
      srcDoc={WORD_PAGE}
      onLoad={(event) => render(event.currentTarget).catch(() => setFailed(true))}
      className={frame}
    />
  );
}

/**
 * Shows an upload in the page: PDFs in the browser's own viewer, Word files, images, and text.
 * Anything else says to download it. The bytes come through the API, so the page holds them.
 */
export function FileViewer({ file }: { file: Pick<FileDetails, 'id' | 'name' | 'size' | 'contentType'> }) {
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
        if (preview.kind === 'pdf' || preview.kind === 'image') {
          url = URL.createObjectURL(new Blob([bytes], { type: preview.type }));
        }
        setShown({ state: 'shown', preview, bytes, url });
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

  if (!viewable || shown.state === 'unviewable') return <Unviewable />;
  if (shown.state === 'loading') return <Skeleton className={frame} aria-label="Loading the file" />;
  if (shown.state === 'failed') {
    return (
      <Alert variant="destructive">
        <AlertTitle>The file didn’t load</AlertTitle>
        <AlertDescription>{shown.message}</AlertDescription>
      </Alert>
    );
  }

  const { preview, bytes, url } = shown;
  switch (preview.kind) {
    case 'text':
      return (
        <pre className="max-h-[75svh] overflow-auto rounded-md border bg-surface-sunken p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
          {preview.text}
        </pre>
      );
    case 'docx':
      return <WordFile bytes={bytes} title={file.name} />;
    case 'image':
      return (
        <div className="flex justify-center rounded-md border bg-surface-sunken p-4">
          <img src={url!} alt={file.name} className="max-h-[75svh] max-w-full object-contain" />
        </div>
      );
    case 'pdf':
      return <iframe src={url!} title={file.name} className={frame} />;
  }
}

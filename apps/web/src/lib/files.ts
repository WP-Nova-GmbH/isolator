import { api, apiResponse } from '@/lib/api';

export interface StoredFile {
  id: string;
  name: string;
  size: number;
}

/** What the file viewer knows about an upload, from GET /files/:id/details. */
export interface FileDetails extends StoredFile {
  contentType: string;
  sha256: string;
  uploadedAt: string;
  uploadedBy: string | null;
  belongsTo:
    | { kind: 'evidence'; title: string; ref: string; entryTitle: string }
    | { kind: 'document'; title: string; documentId: string; version: number }
    | { kind: 'supplier'; title: string; ref: string; supplierName: string }
    | null;
}

/** What the viewer shows in the page. Anything else is only downloaded. */
export type Preview =
  | { kind: 'pdf' | 'image'; type: string }
  | { kind: 'docx' }
  | { kind: 'text'; text: string };

/** Longer text is downloaded, not set in the page. */
const TEXT_LIMIT = 2 * 1024 * 1024;
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
const WORD_EXTENSIONS = ['docx', 'docm', 'dotx', 'dotm'];
const TEXT_EXTENSIONS = ['txt', 'csv', 'tsv', 'log', 'json', 'xml', 'yaml', 'yml', 'md', 'ini', 'conf', 'cfg', 'toml'];

/** Whether a file is worth fetching to view, going by what the upload said it was. */
export function mightPreview({ name, contentType, size }: Pick<FileDetails, 'name' | 'contentType' | 'size'>) {
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  const type = contentType.toLowerCase();
  if (type === 'application/pdf' || extension === 'pdf') return true;
  if (/^image\/(png|jpeg|gif|webp)$/.test(type) || IMAGE_EXTENSIONS.includes(extension)) return true;
  if (type.includes('wordprocessingml') || WORD_EXTENSIONS.includes(extension)) return true;
  const text = type.startsWith('text/') || type === 'application/json' || TEXT_EXTENSIONS.includes(extension);
  return text && size <= TEXT_LIMIT;
}

const IMAGE_SIGNATURES: [string, number[]][] = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/gif', [0x47, 0x49, 0x46, 0x38]],
];

function imageType(head: Uint8Array) {
  const at = (offset: number, ascii: string) =>
    [...ascii].every((char, index) => head[offset + index] === char.charCodeAt(0));
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  return IMAGE_SIGNATURES.find(([, bytes]) => bytes.every((byte, index) => head[index] === byte))?.[0];
}

/** A Word file is a ZIP archive holding word/document.xml, whose name the archive stores as is. */
function isWordFile(all: Uint8Array) {
  const zip = all[0] === 0x50 && all[1] === 0x4b && all[2] === 0x03 && all[3] === 0x04;
  return zip && new TextDecoder('latin1').decode(all).includes('word/document.xml');
}

/**
 * Decides from the bytes, never from the name or the type the upload claimed, so a file can't
 * pass for something the browser would run. Images and PDFs get a type set here, never HTML or
 * SVG; Word files are laid out in a sandboxed frame; text is set as text.
 */
export function previewOf(bytes: ArrayBuffer): Preview | null {
  const head = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 1024));
  const image = imageType(head);
  if (image) return { kind: 'image', type: image };
  // A PDF's header may come after a little junk, which readers skip.
  if (new TextDecoder('latin1').decode(head).includes('%PDF-')) {
    return { kind: 'pdf', type: 'application/pdf' };
  }
  const all = new Uint8Array(bytes);
  if (isWordFile(all)) return { kind: 'docx' };
  if (all.byteLength > TEXT_LIMIT || all.includes(0)) return null;
  try {
    return { kind: 'text', text: new TextDecoder('utf-8', { fatal: true }).decode(all) };
  } catch {
    // Excel on Windows still saves CSV this way.
    return { kind: 'text', text: new TextDecoder('windows-1252').decode(all) };
  }
}

/** The bytes of an upload, fetched through the API so the Member is checked. */
export async function fileContent(id: string) {
  return (await apiResponse(`/files/${id}`)).arrayBuffer();
}

export function uploadFile(file: File) {
  const body = new FormData();
  body.set('file', file);
  return api<StoredFile>('/files', { method: 'POST', body });
}

/**
 * Uploads what a form's file field holds, then saves the record that links to it. An upload whose
 * record is refused is removed again, so nothing is left behind.
 */
export async function withUpload<T>(
  chosen: FormDataEntryValue | null,
  save: (upload: { stored: StoredFile | null; file: File | null }) => Promise<T>,
) {
  const file = chosen instanceof File && chosen.name ? chosen : null;
  const stored = file ? await uploadFile(file) : null;
  try {
    return await save({ stored, file });
  } catch (error) {
    if (stored) await api(`/files/${stored.id}`, { method: 'DELETE' });
    throw error;
  }
}

/** Fetches through the API so the Member is checked, then hands the browser the file. */
export function downloadFile({ id, name }: { id: string; name: string }) {
  return downloadFrom(`/files/${id}`, name);
}

/** Saves what an API path returns as a file with this name. */
export async function downloadFrom(path: string, name: string) {
  const response = await apiResponse(path);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

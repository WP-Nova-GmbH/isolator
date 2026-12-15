import type { DocumentKind } from '@isolator/document-kinds';
import type { State } from '@/components/state-badge';
import type { AuditEvent } from '@/lib/audit';
import type { StoredFile } from '@/lib/files';

export interface IsmsDocument {
  id: string;
  title: string;
  kind: DocumentKind;
  ownerId: string;
  ownerName: string;
  version: number;
  versionInForce: number | null;
  /** The date the latest version itself carries. Null when nobody knows it. */
  datedOn: string | null;
  lastConfirmedAt: string | null;
  withdrawnAt: string | null;
  withdrawnReason: string | null;
  state: State<'document'>;
}

export interface DocumentVersion {
  version: number;
  datedOn: string | null;
  createdBy: string;
  createdAt: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
  upload: StoredFile | null;
}

export interface DocumentDetail extends IsmsDocument {
  content: string;
  upload: (StoredFile & { contentType: string }) | null;
  versions: DocumentVersion[];
  usedAsEvidence: { ref: string; title: string }[];
  deletable: boolean;
  history: AuditEvent[];
}

/** The form fields in DocumentFields, as the API takes them. */
export function documentPayload(form: FormData) {
  return {
    title: form.get('title'),
    kind: form.get('kind'),
    ownerId: form.get('ownerId'),
    content: form.get('content'),
    datedOn: form.get('datedOn') || null,
  };
}

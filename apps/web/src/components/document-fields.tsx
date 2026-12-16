import type { DocumentKind } from '@isolator/document-kinds';
import { FileTextIcon, MessagesSquareIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { DocumentKindSelect } from '@/components/document-kind-select';
import { DraftChatDialog } from '@/components/draft-chat-dialog';
import { DraftDialog, type Draft } from '@/components/draft-dialog';
import { Field, FieldGrid, FieldSection } from '@/components/field';
import { OwnerSelect } from '@/components/owner-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentDetail } from '@/lib/documents';
import { draftTemplate } from '@/lib/drafts';
import { useAppData, usePermissions } from '@/lib/members';

interface DocumentFieldsProps {
  document?: DocumentDetail;
  /** The kind a new Document starts with, such as the one the list was filtered by. */
  defaultKind?: DocumentKind;
  /** A confirmed version stays as it was confirmed. */
  contentLocked?: boolean;
}

/** The fields of a Document. Goes inside a form; documentPayload reads them back out. */
export function DocumentFields({ document, defaultKind, contentLocked = false }: DocumentFieldsProps) {
  const { me, drafting: offered } = useAppData();
  const { canEdit } = usePermissions();
  const [kind, setKind] = useState<DocumentKind | null>(document?.kind ?? defaultKind ?? null);
  // Drafting fills the fields in place, so they stay plain inputs the form reads as typed.
  const title = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLTextAreaElement>(null);
  const [drafting, setDrafting] = useState<{ with: 'records' | 'claude'; replacing: boolean } | null>(null);
  const template = canEdit && !contentLocked ? draftTemplate(kind) : undefined;
  const chat = Boolean(template) && offered.chat;

  function draft(source: 'records' | 'claude') {
    setDrafting({ with: source, replacing: Boolean(content.current?.value.trim()) });
  }

  function fill(draft: Draft) {
    if (content.current) content.current.value = draft.content;
    if (title.current && !title.current.value.trim()) title.current.value = draft.title;
  }

  return (
    <FieldSection label="Document content">
      <Field label="Title" htmlFor="title">
        <Input ref={title} id="title" name="title" defaultValue={document?.title} required />
      </Field>
      <Field label="Kind" htmlFor="kind">
        <DocumentKindSelect id="kind" name="kind" defaultValue={kind} onChange={setKind} />
      </Field>
      <FieldGrid>
        <Field label="Owner" htmlFor="ownerId">
          <OwnerSelect id="ownerId" name="ownerId" defaultValue={document?.ownerId ?? me.id} />
        </Field>
        <Field label="Source date, if known" htmlFor="datedOn">
          <Input
            id="datedOn"
            name="datedOn"
            type="date"
            className="read-only:bg-surface-sunken"
            defaultValue={document?.datedOn ?? ''}
            readOnly={contentLocked}
          />
        </Field>
      </FieldGrid>
      <p className="-mt-2 text-xs text-muted-foreground">
        The date on the document itself. When it was added here is kept separately.
      </p>
      <div className="flex flex-col gap-1.5">
        <div className="flex min-h-8 items-end justify-between gap-2">
          <Label htmlFor="content">Content</Label>
          {template && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => draft('records')}>
                <FileTextIcon />
                Draft from records
              </Button>
              {chat && (
                <Button type="button" variant="outline" size="sm" onClick={() => draft('claude')}>
                  <MessagesSquareIcon />
                  Draft with Claude
                </Button>
              )}
            </div>
          )}
        </div>
        <Textarea
          ref={content}
          id="content"
          name="content"
          className="min-h-90 read-only:bg-surface-sunken"
          defaultValue={document?.content}
          readOnly={contentLocked}
        />
      </div>
      {!contentLocked && (
        <p className="-mt-2 text-xs text-muted-foreground">
          {chat
            ? 'Write it here, paste in the text of a document you already have, or draft it from your records or in a chat with Claude.'
            : template
              ? 'Write it here, paste in the text of a document you already have, or draft it from your records.'
              : 'Write it here, or paste in the text of a document you already have.'}
        </p>
      )}
      {template && drafting?.with === 'records' && (
        <DraftDialog
          template={template}
          replacing={drafting.replacing}
          onFill={fill}
          onClose={() => setDrafting(null)}
        />
      )}
      {template && drafting?.with === 'claude' && (
        <DraftChatDialog
          template={template}
          replacing={drafting.replacing}
          onFill={fill}
          onClose={() => setDrafting(null)}
        />
      )}
    </FieldSection>
  );
}

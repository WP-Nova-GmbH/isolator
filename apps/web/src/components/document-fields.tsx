import type { DocumentKind } from '@isolator/document-kinds';
import { DocumentKindSelect } from '@/components/document-kind-select';
import { Field, FieldGrid, FieldSection } from '@/components/field';
import { OwnerSelect } from '@/components/owner-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { DocumentDetail } from '@/lib/documents';
import { useAppData } from '@/lib/members';

interface DocumentFieldsProps {
  document?: DocumentDetail;
  /** The kind a new Document starts with, such as the one the list was filtered by. */
  defaultKind?: DocumentKind;
  /** A confirmed version stays as it was confirmed. */
  contentLocked?: boolean;
}

/** The fields of a Document. Goes inside a form; documentPayload reads them back out. */
export function DocumentFields({ document, defaultKind, contentLocked = false }: DocumentFieldsProps) {
  const { me } = useAppData();

  return (
    <FieldSection label="Document content">
      <Field label="Title" htmlFor="title">
        <Input id="title" name="title" defaultValue={document?.title} required />
      </Field>
      <Field label="Kind" htmlFor="kind">
        <DocumentKindSelect id="kind" name="kind" defaultValue={document?.kind ?? defaultKind} />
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
      <Field label="Content" htmlFor="content">
        <Textarea
          id="content"
          name="content"
          className="min-h-90 read-only:bg-surface-sunken"
          defaultValue={document?.content}
          readOnly={contentLocked}
        />
      </Field>
      {!contentLocked && (
        <p className="-mt-2 text-xs text-muted-foreground">
          Write it here, or paste in the text of a document you already have.
        </p>
      )}
    </FieldSection>
  );
}

import { documentKindLabel } from '@isolator/document-kinds';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useFetcher } from 'react-router';
import { Field } from '@/components/field';
import { FormDialog, FormDialogBody, FormDialogFooter } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { QuestionField } from '@/components/question-field';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { todayIso } from '@/lib/dates';
import { writeDraft } from '@/lib/drafts';
import { prefilledAnswers } from '@/lib/drafts/answers';
import { neededRecords, shapeRecords } from '@/lib/drafts/records';
import { LANGUAGES, type Answer, type DraftRecords, type DraftTemplate, type Language } from '@/lib/drafts/types';
import { useAppData } from '@/lib/members';
import type { draftRecordsLoader } from '@/routes/draft-records';

export interface Draft {
  title: string;
  content: string;
}

interface DraftDialogProps {
  template: DraftTemplate;
  /** Content already has text, which Fill in replaces. */
  replacing: boolean;
  /** Gets the draft in the chosen language. Nothing is saved: the form it fills is. */
  onFill: (draft: Draft) => void;
  onClose: () => void;
}

const description =
  'Isolator fills in what your records hold. Whatever is still unknown becomes a gap marked [[TODO: …]], which you fill in before confirming.';

/**
 * The records a kind's draft needs, as they are now: null while they load. A failure to load
 * them is the error, to show in place of the form.
 */
export function useDraftRecords(template: DraftTemplate): { records: DraftRecords | null; error?: string } {
  const { me, members } = useAppData();
  const fetcher = useFetcher<typeof draftRecordsLoader>();
  const { load } = fetcher;
  const path = `/drafts/${template.kind}`;
  useEffect(() => {
    load(path);
  }, [load, path]);

  const data = fetcher.data;
  const records = useMemo(
    () =>
      data && 'records' in data
        ? neededRecords(shapeRecords(data.records, { organizationName: me.organizationName, members }), template.needs)
        : null,
    [data, me.organizationName, members, template.needs],
  );
  return { records, error: data && 'error' in data ? data.error : undefined };
}

/**
 * Drafts a Document from the Organization's records and a few questions. Render it only while it
 * is open: each opening loads the records as they are now and asks again. Answers are not kept.
 */
export function DraftDialog({ template, replacing, onFill, onClose }: DraftDialogProps) {
  const { records, error } = useDraftRecords(template);

  return (
    <FormDialog
      title={`Draft from records: ${documentKindLabel(template.kind)}`}
      description={description}
      size="lg"
      onClose={onClose}
    >
      {records ? (
        <Questionnaire
          template={template}
          records={records}
          replacing={replacing}
          onFill={(draft) => {
            onFill(draft);
            onClose();
          }}
        />
      ) : (
        <RecordsLoading error={error} action="Fill in" />
      )}
    </FormDialog>
  );
}

/** A draft dialog while its records load, or why they couldn't be. */
export function RecordsLoading({ error, action }: { error?: string; action: string }) {
  return (
    <>
      <FormDialogBody>
        {error ? <FormError message={error} /> : <p className="text-muted-foreground">Loading your records…</p>}
      </FormDialogBody>
      <FormDialogFooter>
        <Button type="button" disabled>
          {action}
        </Button>
      </FormDialogFooter>
    </>
  );
}

/** Before the draft, so it is read before Fill in, however long the dialog. */
export function ReplaceWarning() {
  return (
    <p className="rounded-md bg-warning-subtle px-3 py-2 text-warning-foreground">
      Fill in replaces the text in Content. Nothing is saved until you save the Document.
    </p>
  );
}

interface QuestionnaireProps {
  template: DraftTemplate;
  records: DraftRecords;
  replacing: boolean;
  onFill: (draft: Draft) => void;
}

function Questionnaire({ template, records, replacing, onFill }: QuestionnaireProps) {
  const today = todayIso();
  const [language, setLanguage] = useState<Language>('en');
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    prefilledAnswers(template.questions, { records, today }),
  );

  function fill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // This form sits in a portal inside the Document form; React would hand the submit on to it.
    event.stopPropagation();
    onFill(writeDraft(template, language, { records, answers, today }));
  }

  return (
    <form className="contents" onSubmit={fill}>
      <FormDialogBody>
        {replacing && <ReplaceWarning />}
        <Field label="Language of the draft" htmlFor="draft-language">
          <NativeSelect
            id="draft-language"
            // The records arrive after the dialog opened, so focus would be left on nothing.
            autoFocus
            value={language}
            onChange={(event) => setLanguage(event.target.value as Language)}
          >
            {LANGUAGES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {template.questions.map((question) => (
          <QuestionField
            key={question.id}
            question={question}
            value={answers[question.id]}
            onChange={(value) => setAnswers((current) => ({ ...current, [question.id]: value }))}
            members={records.members}
          />
        ))}
      </FormDialogBody>
      <FormDialogFooter>
        <Button type="submit">Fill in</Button>
      </FormDialogFooter>
    </form>
  );
}

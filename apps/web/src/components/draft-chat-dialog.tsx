import { countGaps, documentKindLabel, DRAFT_CHAT_LIMITS } from '@isolator/document-kinds';
import { SendIcon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { RecordsLoading, ReplaceWarning, useDraftRecords, type Draft } from '@/components/draft-dialog';
import { Field } from '@/components/field';
import { FormDialog, FormDialogBody, FormDialogFooter } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { todayIso } from '@/lib/dates';
import { writeDraft } from '@/lib/drafts';
import { prefilledAnswers } from '@/lib/drafts/answers';
import { answersFromChat } from '@/lib/drafts/answers-from-chat';
import { afterFailedReply, chatAnswers, ChatError, chatReply, type ChatMessage } from '@/lib/drafts/chat';
import { LANGUAGES, type DraftRecords, type DraftTemplate, type Language } from '@/lib/drafts/types';

const notice =
  'This chat sends this Document’s records and your messages to Claude (Anthropic) through this install’s AI setting. Nothing is stored.';

interface DraftChatDialogProps {
  template: DraftTemplate;
  /** Content already has text, which Fill in replaces. */
  replacing: boolean;
  /** Gets the draft in the chosen language. Nothing is saved: the form it fills is. */
  onFill: (draft: Draft) => void;
  onClose: () => void;
}

/**
 * Drafts a Document from a chat with Claude: a briefing, then a question at a time. Finish turns
 * the conversation into answers, and the kind's template writes the draft from them, as Draft from
 * records does. Render it only while it is open: the conversation is never kept.
 */
export function DraftChatDialog({ template, replacing, onFill, onClose }: DraftChatDialogProps) {
  const { records, error } = useDraftRecords(template);
  // Once the Member has written something, closing asks first.
  const [started, setStarted] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);

  return (
    <FormDialog
      title={`Draft with Claude: ${documentKindLabel(template.kind)}`}
      description={notice}
      size="xl"
      onClose={() => (started ? setConfirmingClose(true) : onClose())}
    >
      {records ? (
        <Chat
          template={template}
          records={records}
          replacing={replacing}
          onStarted={setStarted}
          onFill={(draft) => {
            onFill(draft);
            onClose();
          }}
          closeWarning={
            confirmingClose && (
              <CloseWarning onKeep={() => setConfirmingClose(false)} onClose={onClose} />
            )
          }
        />
      ) : (
        <RecordsLoading error={error} action="Finish" />
      )}
    </FormDialog>
  );
}

function messageOf(failure: unknown): string {
  return failure instanceof ChatError || failure instanceof ApiError
    ? failure.message
    : 'Something went wrong while asking Claude. Try again, or use Draft from records.';
}

interface ChatProps {
  template: DraftTemplate;
  records: DraftRecords;
  replacing: boolean;
  onStarted: (started: boolean) => void;
  onFill: (draft: Draft) => void;
  closeWarning: ReactNode;
}

function Chat({ template, records: loaded, replacing, onStarted, onFill, closeWarning }: ChatProps) {
  // The chat works from the records as they were when it opened, like the prefilled answers: a
  // reload behind the dialog must not restart the briefing.
  const [records] = useState(loaded);
  const [today] = useState(todayIso);
  const [prefilled] = useState(() => prefilledAnswers(template.questions, { records, today }));
  const [language, setLanguage] = useState<Language>('en');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  /** Claude's reply while it streams in: empty until the first words arrive, null when none. */
  const [reply, setReply] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string>();
  /** What a screen reader hears: that Claude is thinking, then the whole reply once, not each piece. */
  const [status, setStatus] = useState('');
  const [finishing, setFinishing] = useState(false);
  /** The draft written after Finish, shown before Fill in. */
  const [draft, setDraft] = useState<Draft>();
  const running = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** How tall the conversation was when last shown, to tell where the Member was before it grew. */
  const shownHeight = useRef(0);
  /** Set when the Member sends: their message, and the reply to it, come into view. */
  const toEnd = useRef(true);
  const summary = useRef<HTMLParagraphElement>(null);

  const ask = useCallback(
    async (history: ChatMessage[]) => {
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      setError(undefined);
      setReply('');
      setStatus('Claude is thinking…');
      let text = '';
      const failed = (message: string) => {
        const { messages: kept, unsent } = afterFailedReply(history);
        setMessages(kept);
        // Unless the Member has started typing something else meanwhile.
        if (unsent) setMessage((typed) => typed || unsent);
        setError(message);
        // The error is announced as an alert.
        setStatus('');
      };
      try {
        await chatReply(
          template.kind,
          { questions: template.questions, answers: prefilled, records, messages: history },
          {
            onText: (piece) => {
              text += piece;
              setReply(text);
            },
            signal: controller.signal,
          },
        );
        if (text.trim()) {
          setMessages([...history, { role: 'assistant', text }]);
          setStatus(text);
        } else failed('Claude sent an empty reply. Try again.');
      } catch (failure) {
        if (!controller.signal.aborted) failed(messageOf(failure));
      } finally {
        if (running.current === controller) {
          running.current = null;
          setReply(null);
        }
      }
    },
    [template, prefilled, records],
  );

  // The briefing comes first, without the Member asking. Closing the chat stops a reply.
  useEffect(() => {
    void ask([]);
    return () => running.current?.abort();
  }, [ask]);

  // A reply streaming in keeps a Member at the end there; one who scrolled up to read stays put.
  useEffect(() => {
    const scroller = body.current;
    if (!scroller) return;
    const grown = scroller.scrollHeight - shownHeight.current;
    const wasAtEnd = scroller.scrollHeight - grown - scroller.scrollTop - scroller.clientHeight < 80;
    if (toEnd.current || wasAtEnd) end.current?.scrollIntoView({ block: 'end' });
    toEnd.current = false;
    shownHeight.current = scroller.scrollHeight;
  }, [messages, reply, error]);

  // Finish swaps the chat for the preview, taking the focused button with it.
  useEffect(() => {
    if (draft) summary.current?.focus();
  }, [draft]);

  // Once the Member has written something, closing asks first.
  const written = messages.some((entry) => entry.role === 'user') || message.trim() !== '';
  useEffect(() => onStarted(written), [onStarted, written]);

  const fromMember = messages.filter((entry) => entry.role === 'user').length;
  const atLimit = fromMember >= DRAFT_CHAT_LIMITS.memberMessages;
  // Claude's turn: the briefing is missing, or a reply is on its way. A failed reply hands the
  // Member's message back, so only a missing briefing needs Try again.
  const waitingForClaude = messages.at(-1)?.role !== 'assistant';
  const canSend = reply === null && !finishing && !waitingForClaude && !atLimit;

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // This form sits in a portal inside the Document form; React would hand the submit on to it.
    event.stopPropagation();
    const text = message.trim();
    if (!canSend || !text) return;
    const history: ChatMessage[] = [...messages, { role: 'user', text }];
    toEnd.current = true;
    setMessages(history);
    setMessage('');
    void ask(history);
  }

  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Safari ends a composition before the Enter that confirms it, which then has key code 229.
    const composing = event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
    if (event.key === 'Enter' && !event.shiftKey && !composing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function startAgain() {
    setMessages([]);
    void ask([]);
  }

  async function finish() {
    // Closing the chat or starting again stops this request too, as it does a reply.
    const controller = new AbortController();
    running.current = controller;
    setFinishing(true);
    setError(undefined);
    try {
      const given = await chatAnswers(
        template.kind,
        { questions: template.questions, answers: prefilled, records, messages, language },
        controller.signal,
      );
      // Whatever the chat didn't settle stays as the records prefilled it, as in the questionnaire.
      const answers = { ...prefilled, ...answersFromChat(template.questions, given, records, prefilled) };
      setDraft(writeDraft(template, language, { records, answers, today }));
    } catch (failure) {
      if (!controller.signal.aborted) setError(messageOf(failure));
    } finally {
      if (running.current === controller) running.current = null;
      setFinishing(false);
    }
  }

  if (draft) {
    const gaps = countGaps(draft.content);
    return (
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onFill(draft);
        }}
      >
        <FormDialogBody>
          {replacing && <ReplaceWarning />}
          <p ref={summary} tabIndex={-1} className="text-muted-foreground outline-none">
            {gaps === 0
              ? 'No gaps left. Read it through before you save.'
              : gaps === 1
                ? '1 gap left, marked [[TODO: …]]. Fill it in before confirming, or go back to the chat.'
                : `${gaps} gaps left, marked [[TODO: …]]. Fill them in before confirming, or go back to the chat.`}
          </p>
          <div className="whitespace-pre-wrap rounded-md border border-border bg-surface-sunken px-3 py-2 text-sm">
            {draft.content}
          </div>
        </FormDialogBody>
        {closeWarning}
        <FormDialogFooter>
          <Button type="button" variant="outline" onClick={() => setDraft(undefined)}>
            Back to chat
          </Button>
          <Button type="submit">Fill in</Button>
        </FormDialogFooter>
      </form>
    );
  }

  return (
    <form className="contents" onSubmit={send}>
      <FormDialogBody ref={body}>
        <Field label="Language of the draft" htmlFor="draft-chat-language">
          <NativeSelect
            id="draft-chat-language"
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
        <div className="flex flex-col gap-4">
          {messages.map((entry, index) => (
            <ChatEntry key={index} {...entry} />
          ))}
          {reply !== null &&
            (reply ? (
              <ChatEntry role="assistant" text={reply} />
            ) : (
              <p className="text-muted-foreground">Claude is thinking…</p>
            ))}
          {error && <FormError message={error} />}
          {waitingForClaude && reply === null && !finishing && (
            <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => void ask(messages)}>
              Try again
            </Button>
          )}
          {atLimit && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-subtle px-3 py-2 text-warning-foreground">
              <span>This chat has reached {DRAFT_CHAT_LIMITS.memberMessages} messages. Finish it, or start again.</span>
              <Button type="button" size="sm" variant="ghost" onClick={startAgain}>
                Start again
              </Button>
            </div>
          )}
          <div ref={end} />
        </div>
        <p className="sr-only" role="status">
          {status}
        </p>
      </FormDialogBody>
      {/* Outside the scrolling conversation, so they stay in view. */}
      {closeWarning}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end gap-2">
          <Textarea
            aria-label="Your message"
            aria-describedby="draft-chat-keys"
            // The records arrive after the dialog opened, and Back to chat brings it back: either way
            // the message box is where the Member goes on.
            autoFocus
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={sendOnEnter}
            maxLength={DRAFT_CHAT_LIMITS.messageLength}
            rows={2}
            disabled={atLimit}
            placeholder="Answer Claude, or ask why something is needed"
          />
          <Button type="submit" aria-label="Send" disabled={!canSend || !message.trim()}>
            <SendIcon />
          </Button>
        </div>
        <p id="draft-chat-keys" className="text-xs text-muted-foreground">
          Enter sends, Shift+Enter starts a new line.
        </p>
      </div>
      <FormDialogFooter>
        <Button type="button" disabled={reply !== null || finishing} onClick={() => void finish()}>
          {finishing ? 'Finishing…' : 'Finish'}
        </Button>
      </FormDialogFooter>
    </form>
  );
}

function ChatEntry({ role, text }: ChatMessage) {
  return role === 'assistant' ? (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">Claude</span>
      <p className="whitespace-pre-wrap">{text}</p>
    </div>
  ) : (
    <p className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-lg bg-neutral-subtle px-3 py-2">
      <span className="sr-only">You: </span>
      {text}
    </p>
  );
}

function CloseWarning({ onKeep, onClose }: { onKeep: () => void; onClose: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-subtle px-3 py-2 text-warning-foreground"
    >
      <span>The conversation isn’t kept. Close the chat anyway?</span>
      <span className="flex gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onKeep}>
          Keep chatting
        </Button>
        <Button type="button" size="sm" variant="destructive" onClick={onClose}>
          Close chat
        </Button>
      </span>
    </div>
  );
}

import { DRAFT_CHAT_LIMITS, type QuestionShape } from '@isolator/document-kinds';
import { z } from 'zod';

// What the chat dialog sends. The records are the ones it loaded through the Organization's own
// endpoints; they go to Claude for this request only and are neither stored nor logged.

export const { memberMessages: MAX_MEMBER_MESSAGES, messageLength: MAX_MESSAGE_LENGTH } = DRAFT_CHAT_LIMITS;

const id = z.string().trim().min(1);
const option = z.object({ value: id, label: z.string() });
const cellTypes = z.enum(['text', 'longText', 'date', 'member']);

const column = z.discriminatedUnion('type', [
  z.object({ id, label: z.string(), type: cellTypes }),
  z.object({ id, label: z.string(), type: z.literal('choice'), options: z.array(option).min(1) }),
]);

const base = { id, label: z.string().min(1), hint: z.string().optional() };

export const questionShape: z.ZodType<QuestionShape> = z.discriminatedUnion('type', [
  z.object({ ...base, type: cellTypes }),
  z.object({ ...base, type: z.literal('lines') }),
  z.object({ ...base, type: z.literal('choice'), options: z.array(option).min(1) }),
  z.object({ ...base, type: z.literal('yesNo') }),
  z.object({ ...base, type: z.literal('table'), columns: z.array(column).min(1) }),
]);

const message = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1, 'A message is empty.'),
});

export type ChatMessage = z.output<typeof message>;

/**
 * Claude's briefing comes first, then the Member and Claude take turns. The chat sends it while
 * it waits for Claude, so it ends with the Member, or is empty before the briefing.
 */
const conversation = z
  .array(message)
  .superRefine((messages, context) => {
    if (messages.some((entry, index) => entry.role !== (index % 2 === 0 ? 'assistant' : 'user'))) {
      context.addIssue({ code: 'custom', message: 'The conversation is out of order. Start the chat again.' });
    }
    const fromMember = messages.filter((entry) => entry.role === 'user');
    if (fromMember.length > MAX_MEMBER_MESSAGES) {
      context.addIssue({ code: 'custom', message: `This chat has reached ${MAX_MEMBER_MESSAGES} messages. Finish it, or start again.` });
    }
    if (fromMember.some((entry) => entry.text.length > MAX_MESSAGE_LENGTH)) {
      context.addIssue({ code: 'custom', message: `Keep each message under ${MAX_MESSAGE_LENGTH.toLocaleString('en')} characters.` });
    }
  });

const context = {
  questions: z.array(questionShape).max(20),
  answers: z.record(z.string(), z.unknown()),
  records: z.record(z.string(), z.unknown()),
};

export const chatInput = z.object({
  ...context,
  messages: conversation.refine(
    (messages) => messages.length === 0 || messages.at(-1)!.role === 'user',
    'Claude is waiting for your message.',
  ),
});

export type ChatInput = z.output<typeof chatInput>;

/** Finish may come after any reply, or before the briefing has arrived. */
export const answersInput = z.object({
  ...context,
  language: z.enum(['en', 'de'], 'Choose English or German for the draft.'),
  messages: conversation,
});

export type AnswersInput = z.output<typeof answersInput>;

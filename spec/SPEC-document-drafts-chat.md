# Spec Delta: Draft a Document in a chat with Claude

Status: implemented

Changes [Document drafts — V1](SPEC-document-drafts.md). Everything not named here stays as that spec says.

## Objective

Two things about **Draft from records** don't work for you: the questions come as one long form, and nothing explains what the Document is for. This change adds a second way to draft, **Draft with Claude**, next to the first one, so you can try both on the same kinds and compare them.

In the chat, Claude first explains the Document: what it is for, what an auditor looks for, what Isolator already knows from the records, and what is still missing. Then it asks for the missing facts one at a time, in plain words, and asks a follow-up when an answer is vague. The Member decides when they are done. Isolator then writes the draft with the **same template** Draft from records uses, so both ways produce the same kind of text, and only the way of asking differs.

### Decisions

Made on 2026-12-16.

| Decision | Choice | Why |
|---|---|---|
| How the facts are gathered | **A chat with Claude**, next to the questionnaire | The long form and the missing guidance were the problem. Decided by you. |
| How Isolator reaches the model | **The Claude API, with an API key and base URL set for the whole install** | ChatGPT sign-in only works self-serve for apps on the user's own computer; a server that several Members use counts as a hosted app and needs OpenAI's approval. Decided by you. |
| Draft from records | **Stays.** Both buttons sit beside Content. | So the two can be compared. Decided by you. |
| Briefing | **At the start of each Document**, before the first question | Decided by you. |
| When the chat ends | **The Member says when they're done** | Decided by you. |
| Who writes the Document text | **The templates, as today. Claude only fills in the answers to the kind's questions.** | Approved by you. It keeps the parts of [ADR 0011](../docs/adr/0011-documents-are-drafted-from-records-and-questions.md) that matter most: our own wording and never ISO text, German terms from one list, gaps instead of guesses, and text that tests can check. It also makes the comparison fair, because the same answers give the same draft either way. |
| Who can turn it on | **The install's operator, by setting the API key.** There is no switch per Organization. | Approved by you. A switch per Organization needs a schema change (deferred). |

These change ADR 0011's first decision ("a questionnaire, not a chat bot or AI") and the rule that records never leave the install. That is hard to reverse, so it gets **ADR 0012**.

## Current behavior

See [Where drafting is offered](SPEC-document-drafts.md#where-drafting-is-offered) and [The dialog](SPEC-document-drafts.md#the-dialog). The questionnaire dialog shows all of a kind's questions at once, prefilled from records, and Fill in puts the template's text into Content. Nothing leaves the install.

## New behavior

### Settings

| Setting | Meaning |
|---|---|
| `ANTHROPIC_API_KEY` | Turns the chat on. Without it, the install behaves exactly as today. |
| `ANTHROPIC_BASE_URL` | Optional. Sends requests to a gateway or proxy that speaks the Claude Messages API, for example one that keeps traffic in the EU. Without it, requests go to Anthropic. |
| `ANTHROPIC_MODEL` | Optional. A gateway may name models differently. Default: `claude-opus-5-5`. |

The key stays on the server. The browser only learns whether the chat is available.

### Where it is offered

**Draft with Claude** sits beside **Draft from records**, in the same places and under the same rules: the New Document page and the Edit dialog of a draft version, for the 23 kinds that have a template. It shows only when the install has an API key and the Member is an Administrator or Editor. The API refuses everyone else, as it does for any other change.

### The chat dialog

"Pages show, dialogs change": the chat is a dialog, opened from the button.

1. **Before the first message,** the dialog says what is sent and where: "This chat sends this Document's records and your messages to Claude (Anthropic) through this install's AI setting. Nothing is stored." It also shows the draft language, English or Deutsch, as the questionnaire does.
2. **Briefing.** Claude starts on its own, and the reply streams in. In a few short paragraphs it says:
   - what the Document is for;
   - what an auditor will look for in it;
   - what Isolator already has from the records;
   - which facts are still missing.
3. **Questions.** Claude asks for one missing fact at a time.
   - It may offer common practice, but only as a suggestion the Member can accept, change or refuse.
   - It asks a follow-up when an answer is vague.
   - It explains why a fact is needed when asked.
4. **Finish.** The Member presses **Finish** whenever they want, even with questions still open.
   - Isolator asks Claude for the answers in a fixed format built from the kind's questions.
   - It checks every value. A Member who isn't in the records, an option that isn't offered, or a malformed date is dropped, and the draft shows a gap there.
   - Then the kind's template writes the draft in the chosen language.
5. **Preview.** The dialog shows the draft text and how many gaps are left.
   - **Back to chat** fills more gaps.
   - **Fill in** works as today: it puts the text into Content, and into Title if that is empty. It warns first when Content already has text. Nothing is saved until the Member saves.
6. **Closing** the dialog with a conversation in it asks first, because the conversation is not kept.

### What Claude is told

The instructions live in the API, in English, in our own words. They say:

- **Only facts given.** Never state a fact about the Organization that the Member didn't give in this chat and the records don't show. When unsure, leave the answer empty; the draft shows a gap.
- **No standard text.** Explain in its own words, and never quote ISO/IEC 27001 or 27002 or a national edition. It may name clause numbers.
- **Stay on this Document.** Decline anything unrelated.
- **Language.** Reply in the language the Member writes in. When the draft is German, write free-text answers in German.

The kind's label, clause references, questions with their hints, the records the kind needs, and the prefilled answers go in with the instructions.

### What is sent, and what is kept

- **Sent, only while a Member uses the chat:**
  - the Organization's name;
  - the records the kind's template needs, as the questionnaire loads them today, which includes Members' names;
  - the kind's questions and prefilled answers;
  - the conversation.
- **Never sent:** files, Evidence, the Audit trail, other kinds' records, or another Organization's data.
- **Kept:** nothing. There is no table and no migration. Messages and records aren't written to the logs. The conversation lives in the dialog and is gone when it closes. Answers are still not stored, as in V1.
- **Where the records come from:** the browser sends the records it loaded through the existing endpoints, which are scoped by Organization. The API passes them to Claude without storing them, so a Member can only send what they could already read and type.

### Limits and failures

- **Conversation size:** at most 50 Member messages per conversation, and 4,000 characters per message. After that the dialog asks the Member to finish or start again.
- **When Claude can't be reached** (wrong key, rate limit, overload, network): the chat shows what went wrong in one plain sentence and keeps the conversation. Draft from records still works.
- **Refusals:** requests opt into Anthropic's server-side fallback model. A refusal that still comes back is shown as "Claude couldn't answer that", with the conversation kept.

## Tech

- **New dependency:** `@anthropic-ai/sdk` in `apps/api`.
- **Model:** `claude-opus-5-5`, which always thinks adaptively. Effort is set explicitly to `medium`.
- **Chat turns** stream to the browser.
- **Prompt caching:** the instructions and records come first and are cached, and the conversation is appended after them.
- **Finish** is one request with a JSON schema built from the kind's questions.
- **Provider wiring:** the client is a Nest provider that is `null` without a key, like the GitHub App ([ADR 0009](../docs/adr/0009-repositories-are-read-through-a-github-app.md)). Tests replace it with a fake, so no test calls the API.

### Project structure

```
apps/api/src/drafting/                         the chat: provider, controller, instructions, schema from questions
packages/document-kinds/src/index.ts           the shape of a question, shared by the web and the API
apps/web/src/lib/drafts/answers-from-chat.ts   checks Claude's answers against the questions and records
apps/web/src/components/draft-chat-dialog.tsx  the chat dialog
apps/web/src/components/document-fields.tsx    Draft with Claude beside Draft from records
docs/adr/0012-documents-can-be-drafted-in-a-chat-with-claude.md
docs/deployment.md                             the three settings, what is sent, and a data processing agreement
docs/roadmap.md                                the open question on the AI provider
docs/design-system.md                          the chat dialog
```

## Testing

- **API, with a fake client:**
  - Without a key, the chat routes answer 404 and nothing goes out.
  - Reviewers and Auditors get 403.
  - The request carries the instructions, the kind's questions and the records sent, and nothing else.
  - The base URL and model settings are used.
  - Errors from the client become the plain messages above.
  - Nothing is written to the database.
- **Schema from questions:** one test per question type (text, long text, date, Member, lines, choice, yes/no, table). The schema only allows what the question allows.
- **Answers from the chat:** valid values pass. An unknown Member, an option that isn't offered, a bad date, or an extra field is dropped and becomes a gap. With the same answers, Draft with Claude and Draft from records produce the same text.
- **UI:** checked on a throwaway page with a fake stream. The flow to check is: the notice, the briefing, the questions, Finish, the preview, Back to chat, Fill in, the replace warning and the close warning.
- **Real model:** one conversation per category of kinds, run by you with your own key, since every run costs money. This machine has no Clerk keys, as before.

## Boundaries

Changes to the [V1 boundaries](SPEC-document-drafts.md#boundaries):

- **Never "send Organization data outside the install"** becomes: send it only to the Claude endpoint the install sets, only while a Member uses the chat, and only what is listed under [What is sent](#what-is-sent-and-what-is-kept).
- **Ask first "anything that calls an outside service, including AI"** is settled for this chat. A second provider, or AI anywhere else, still needs asking first.
- **Always:** the templates write all Document text; Claude's replies are never saved into a Document. `deployment.md` says what is sent, and that the operator needs a data processing agreement with Anthropic or their gateway, because Members' names are personal data.
- **Never:** log messages, records or answers. Store the conversation. Call Claude from the browser.

## Success criteria

1. Without `ANTHROPIC_API_KEY`, nothing changes: no button, the chat routes answer 404, and no request leaves the install.
2. With a key, Administrators and Editors see **Draft with Claude** beside **Draft from records** in exactly the places where Draft from records shows. Reviewers and Auditors don't see it, and the API refuses them.
3. The chat opens with a streamed briefing that names the Document's purpose, what the records already cover and what is missing, before the Member types anything.
4. Finish turns the conversation into answers that are checked against the kind's questions and records. The draft comes from the kind's template, and its gaps count as they do today. The same answers give the same text as Draft from records.
5. Nothing is stored or logged. There are no new tables or migrations, and the only new dependency is `@anthropic-ai/sdk`.
6. `ANTHROPIC_BASE_URL` and `ANTHROPIC_MODEL` are used when set.
7. A failed or refused request leaves the conversation in place and says what happened.
8. `npm run typecheck`, `npm test` and `npm run build` pass, and the docs are updated: ADR 0012, deployment, roadmap and design system.

## Out of scope (deferred)

- **Claude writing Document text.** It would bring back the risks of ISO wording, untestable output and invented facts.
- **A switch per Organization** to turn the chat on or off. It needs a schema change.
- **Keeping conversations**, or resuming one after the dialog closes.
- **Showing usage or cost** per Organization or Member.
- **Bedrock, Vertex AI or Foundry clients.** A gateway behind `ANTHROPIC_BASE_URL` must speak the Claude Messages API.
- **Marking versions drafted with Claude**, in the Audit trail or anywhere else. As in V1, the saved text is the record.
- **AI anywhere else** in Isolator, such as risk assessments.
- **Measuring the comparison.** You compare by trying both; nothing is recorded.

## Open questions

None. Both were settled when you approved this spec on 2026-12-16: Claude fills the answers and the templates write the text, and the install's API key is the only switch.

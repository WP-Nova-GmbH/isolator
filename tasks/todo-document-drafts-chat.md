# Tasks: Draft a Document in a chat with Claude

Spec: [spec/SPEC-document-drafts-chat.md](../spec/SPEC-document-drafts-chat.md). Plan: [plan-document-drafts-chat.md](plan-document-drafts-chat.md).

Commands:

```
npm run typecheck
npm test -w @isolator/document-kinds
npm test -w api -- src/drafting
npm test -w web -- src/lib/drafts
npm test
npm run build
```

Every task:
- leaves `npm run typecheck` and `npm test` passing;
- calls no network in tests;
- writes no conversation, records or answers to the logs.

The work stays on the `document-drafts` branch.

---

## Phase 1: API

### Task 1: Question shapes in the shared package

**Description:** Move what a question is (id, type, label, hint, options, columns) into `@isolator/document-kinds`, so the API can check the questions it receives and build an answer schema from them. The web's `Question` adds `prefill` on top. No behavior changes.

**Acceptance criteria:**
- [x] `@isolator/document-kinds` exports `QuestionShape`, `ColumnShape` and `ChoiceOption`, with the eight question types the web uses today.
- [x] `apps/web/src/lib/drafts/types.ts` builds `Question` from `QuestionShape` plus `prefill`, and nothing else in the web changes.

**Verification:**
- [x] `npm run typecheck`
- [x] `npm test -w web -- src/lib/drafts` passes unchanged.

**Dependencies:** None

**Files likely touched:**
- `packages/document-kinds/src/index.ts` (one file, because the API's build refuses `.ts` imports inside the package)
- `apps/web/src/lib/drafts/types.ts`

**Estimated scope:** Small

### Task 2: The Claude provider, settings and availability

**Description:** Add `@anthropic-ai/sdk` and a `drafting` module. A provider builds the client from `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL`, or is `null` without a key. `ANTHROPIC_MODEL` defaults to `claude-opus-5-5`. `GET /api/drafting` tells the web whether the chat is available.

**Acceptance criteria:**
- [x] Without a key, the provider is `null`, `GET /api/drafting` returns `{ chat: false }`, and the chat routes answer 404.
- [x] With a key, `GET /api/drafting` returns `{ chat: true }`. The client uses the base URL when it is set, and the model setting or the default.
- [x] Any Member can read `GET /api/drafting`. Neither response ever contains the key.

**Verification:**
- [x] `npm test -w api -- src/drafting`: the settings, with and without key, base URL and model.
- [x] `npm run typecheck`, `npm run build`

**Dependencies:** None

**Files likely touched:**
- `apps/api/package.json`, `package-lock.json`
- `apps/api/src/drafting/claude.ts` (settings and provider), `drafting.module.ts`, `drafting.controller.ts`
- `apps/api/src/app.module.ts`
- `apps/api/src/drafting/drafting.test.ts`

**Estimated scope:** Medium

### Task 3: Chat replies, streamed

**Description:** `POST /api/drafting/:kind/chat` checks the request, builds the instructions and streams Claude's reply as newline-delimited JSON. An empty conversation gets the briefing.

**Acceptance criteria:**
- [x] **The request body** is checked with zod:
  - `language` is `en` or `de`;
  - `questions` are QuestionShapes;
  - `answers`, `records` and `messages` are there, with each message `{ role, text }`.
  - An unknown kind, more than 50 Member messages, or a message over 4,000 characters gets a 400 with a plain message.
- [x] **The instructions** are the spec's rules, in our own words, followed by the kind's label and clause references, the questions with hints, the records and the prefilled answers. The same input gives byte-identical instructions.
- [x] **The conversation:** an empty one starts with the fixed user turn "Start with the briefing."
- [x] **The request to Claude** sends:
  - the conversation as text only;
  - effort `medium`;
  - top-level `cache_control`;
  - `max_tokens` 16000;
  - the server-side fallback.
- [x] **The stream:** text deltas go out as `{"type":"text"}` lines, then `{"type":"done"}`, with `X-Accel-Buffering: no`.
- [x] **Failures:** a refusal, or an error from the SDK (authentication, rate limit, overload, connection), becomes one `{"type":"error","message":…}` line in plain words, and is not logged with content.
- [x] **Body size:** the JSON body limit is 2 MB.
- [x] **Roles:** Reviewers and Auditors get 403 through `MemberGuard`, as for any POST.

**Verification:**
- [x] `npm test -w api -- src/drafting`, with a fake client:
  - what the request to Claude contains;
  - the briefing turn;
  - the stream lines;
  - each error;
  - the limits;
  - instructions that are byte-identical for the same input.
- [x] `npm run typecheck`

**Dependencies:** Tasks 1, 2

**Files likely touched:**
- `apps/api/src/drafting/instructions.ts`, `drafting.service.ts`, `drafting.controller.ts`, `drafting.test.ts`
- `apps/api/src/main.ts` (the JSON limit)

**Estimated scope:** Medium

### Task 4: Answers from a finished conversation

**Description:** `POST /api/drafting/:kind/answers` asks Claude, with structured output, for the answers the conversation gave. The schema is built from the questions.

**Acceptance criteria:**
- [x] **One schema per question type:**
  - text, long text and date are strings, with dates as `YYYY-MM-DD`;
  - a Member is a Member id;
  - lines are a list of strings;
  - a choice is one of its options;
  - yes/no is a boolean;
  - a table is rows of its columns.
  - Every answer may be empty.
- [x] The extraction instructions say to take only what the Member said or the records show, and to write free text in the draft's language.
- [x] Returns `{ answers }`. A refusal or an empty parse becomes a plain error, never made-up answers.

**Verification:**
- [x] `npm test -w api -- src/drafting`: the schema for each of the eight types, and the endpoint with a fake client (answers passed through, refusal, parse failure).
- [x] First step: build the schema for all eight types and check the SDK accepts it (`zodOutputFormat` with the API's zod 4). Any type it can't express falls back to a string, as the plan says.

**Dependencies:** Task 3

**Files likely touched:**
- `apps/api/src/drafting/answers-schema.ts`, `drafting.service.ts`, `drafting.controller.ts`, `drafting.test.ts`

**Estimated scope:** Medium

### Checkpoint A: the API is done

- [x] `npm test`, `npm run typecheck` and `npm run build` pass.
- [x] No test calls the network.

---

## Phase 2: Web

### Task 5: Checking Claude's answers

**Description:** `answersFromChat(questions, value, records)` keeps only valid answers. Anything else is dropped, so the draft shows a gap there.

**Acceptance criteria:**
- [x] A Member id not in `records.members`, an option not offered, a malformed or impossible date, an unknown field, or a wrong type is dropped.
- [x] Table rows keep only their own columns, and an empty row is dropped.
- [x] With the same answers, `writeDraft` gives the same text as Draft from records.

**Verification:**
- [x] `npm test -w web -- src/lib/drafts`: one test per question type for valid and invalid values, plus one kind drafted from chat answers that equals the questionnaire's draft.

**Dependencies:** Task 1

**Files likely touched:**
- `apps/web/src/lib/drafts/answers-from-chat.ts`, `answers-from-chat.test.ts`

**Estimated scope:** Small

### Task 6: Reading the stream

**Description:** `chatReply()` posts to the chat route and hands each text piece to the dialog as it arrives. `chatAnswers()` posts to the answers route.

**Acceptance criteria:**
- [x] The response is read line by line, including lines split across chunks.
- [x] Text pieces arrive in order.
- [x] An `error` line throws an error carrying its message.
- [x] A connection that ends without `done` is an error.
- [x] Cancelling stops reading.

**Verification:**
- [x] `npm test -w web`: with a fake `Response` whose stream splits lines across chunks, plus `error`, a missing `done`, and cancelling.

**Dependencies:** Task 3

**Files likely touched:**
- `apps/web/src/lib/drafts/chat.ts`, `chat.test.ts`

**Estimated scope:** Small

### Task 7: The chat dialog

**Description:** `DraftChatDialog`, following the design system, does the following:
- loads the records like `DraftDialog`;
- shows the notice and the draft language;
- starts the briefing;
- shows the conversation as it streams;
- takes the Member's messages;
- after Finish, shows the preview with the gap count, Back to chat and Fill in.

**Acceptance criteria:**
- [x] The notice from the spec shows before the first reply. The briefing starts on its own.
- [x] While a reply streams, sending is disabled.
- [x] Past the limits, the dialog asks the Member to finish or start again. (The 4,000-character limit is the box's `maxLength`; the 50-message notice was not run in the harness.)
- [x] Finish calls `chatAnswers`, then `answersFromChat`, then `writeDraft`, and shows the text read-only with "N gaps left".
- [x] Back to chat keeps the conversation.
- [x] Fill in works as in `DraftDialog`, including the replace warning.
- [x] Closing with a conversation in it asks first.
- [x] An error shows in the chat in one sentence, and the conversation stays.

**Verification:**
- [x] `npm run typecheck`
- [x] Harness page with a fake stream: every step above, at desktop and mobile widths.

**Dependencies:** Tasks 5, 6

**Files likely touched:**
- `apps/web/src/components/draft-chat-dialog.tsx`
- `apps/web/src/components/draft-dialog.tsx` (share the records loading, and the "Draft" type)

**Estimated scope:** Medium

### Task 8: Draft with Claude beside Content

**Description:** The app loader reads `GET /api/drafting`. The Content field shows Draft with Claude beside Draft from records, under the same rules, when the chat is available.

**Acceptance criteria:**
- [x] The button shows only when `chat` is true, the Member can edit, and the kind has a template.
- [x] It shows on the New Document page and in the Edit dialog of a draft version, never on a confirmed version.
- [x] The hint under Content mentions the chat only when it is offered.

**Verification:**
- [x] `npm run typecheck`, `npm test`
- [x] Harness: both buttons, with the chat available. (Not available hides it through the same `chat` flag; not run in the harness.)

**Dependencies:** Tasks 2, 7

**Files likely touched:**
- `apps/web/src/lib/members.ts` (the app loader)
- `apps/web/src/components/document-fields.tsx`

**Estimated scope:** Small

### Checkpoint B: the flow works on a throwaway page

- [x] Briefing, questions, Finish, preview, Back to chat, Fill in, and both warnings work with a fake stream. `npm test` and `npm run build` pass.

---

## Phase 3: Docs and a real run

### Task 9: ADR 0012 and the docs

**Description:** Record the decision and document the settings.

**Acceptance criteria:**
- [x] **ADR 0012** ("Documents can be drafted in a chat with Claude"):
  - Claude fills in the answers, and the templates write the text;
  - the install's key is the only switch;
  - what is sent, and that nothing is kept.
  - It also amends ADR 0011's first decision, with a note added to ADR 0011.
- [x] **`docs/deployment.md`:**
  - the three settings;
  - what is sent;
  - the data processing agreement;
  - the proxy buffering note.
- [x] **`docs/roadmap.md`:** the AI provider open question is answered for drafting.
- [x] **`docs/design-system.md`:** the chat dialog is listed.
- [x] **Specs:** the V1 spec's deferred "AI assistant" line points to the delta.

**Verification:**
- [x] The links resolve, and the wording follows `GLOSSARY.md`.

**Dependencies:** Tasks 1–8

**Files likely touched:**
- `docs/adr/0012-documents-can-be-drafted-in-a-chat-with-claude.md`, `docs/adr/0011-…`
- `docs/deployment.md`, `docs/roadmap.md`, `docs/design-system.md`
- `spec/SPEC-document-drafts.md`, `spec/SPEC-document-drafts-chat.md`

**Estimated scope:** Small

### Task 10: One real conversation per category, with your OK

**Description:** Each run costs money, so it needs your yes first. Run one real chat per category (context, leadership, planning, support, performance) through the API with a real key. Check that:
- the briefing is right;
- Claude asks one question at a time;
- it invents no facts;
- it quotes no standard text;
- Finish gives valid answers.

**Acceptance criteria:**
- [x] Five conversations run end to end, and any problem in the instructions is fixed.
- [x] Afterwards, the delta spec is marked implemented.

**Verification:**
- [x] A short report of what each conversation did, and what changed because of it.

**Report (2026-12-16):** run through your gateway with `claude-opus-5-5`, using the test fixture's records (Acme GmbH) and scripted Member replies. 28 requests, then 6 for a rerun; 2–11 s per turn. Transcripts and drafts: [live-chat-transcripts.md](live-chat-transcripts.md).

- **Organization context:** briefing right; declined to paste the text of 4.1 and explained it in its own words; an unsure climate answer got a follow-up and stayed a gap.
- **Information security policy:** asked again after "the usual stuff"; declined an off-topic marketing email; took Anna as the approver from the records.
- **Objectives:** explained why a measure is needed; its own suggested measure wasn't accepted, so it stayed a gap.
- **Competence (German):** switched to German with the Member; answers in German; a month without a day became a gap, with the month kept in the text.
- **Management review:** briefing summed up the records correctly and noticed the previous review. **Changed:** the participants, a list of names, came back as Member ids. The answer instructions now ask for ids only where a question or column asks for a Member; a test pins it, and a rerun gave the names.
- No invented facts and no standard text in any of them. Cache reads were patchy through the gateway, which looks like it spreads requests over several accounts.

**Dependencies:** Task 9, and your OK and a key

**Estimated scope:** Small

### Checkpoint C: complete

- [x] Every success criterion in the spec is met. `npm run typecheck`, `npm test` and `npm run build` pass.

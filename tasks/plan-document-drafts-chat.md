# Implementation Plan: Draft a Document in a chat with Claude

Source spec: [spec/SPEC-document-drafts-chat.md](../spec/SPEC-document-drafts-chat.md) (approved 2026-12-16). Tasks: [todo-document-drafts-chat.md](todo-document-drafts-chat.md).

`tasks/plan.md` and `tasks/todo.md` hold the V1 plan, so this plan has its own files.

## Overview

A **Draft with Claude** button beside **Draft from records** opens a chat dialog.

- **API:** a new `drafting` module talks to the Claude API with the install's key, streams chat replies, and turns a finished conversation into answers.
- **Web:** checks those answers against the questions and the records, writes the draft with the kind's existing template, and shows a preview before Fill in.
- **Storage:** nothing is stored.

## Architecture decisions

- **The browser holds the conversation; the API holds nothing.** Each chat request carries everything the API needs: the language, the kind's question shapes, the prefilled answers, the records the dialog already loaded, and the conversation so far.
  - The API builds the instructions itself, so the endpoint can't be used as a general chat.
  - It passes the records to Claude without storing or logging them.
- **Question shapes move to `@isolator/document-kinds`.** That covers the id, type, label, hint, options and columns. Prefill functions stay in the web.
  - The API can then check the questions it receives and build the answer schema from them.
  - The web and the API can't drift apart.
- **Endpoints, under the existing `MemberGuard`, so only Administrators and Editors can post:**
  - `GET /api/drafting` returns `{ chat: boolean }`, read by the app loader.
  - `POST /api/drafting/:kind/chat` streams a reply as newline-delimited JSON: `{"type":"text","text":…}`, then `{"type":"done"}` or `{"type":"error","message":…}`. Newline-delimited JSON is simpler than server-sent events for a POST with fetch. It sends `X-Accel-Buffering: no` so nginx-style proxies don't hold the stream back.
  - `POST /api/drafting/:kind/answers` returns `{ answers }`, using structured output with a schema built from the questions.
- **The Claude client** is a Nest provider, `null` without `ANTHROPIC_API_KEY`, like `GITHUB`. It reads `ANTHROPIC_BASE_URL`, and `ANTHROPIC_MODEL` with `claude-opus-5-5` as the default. Tests inject a fake.
- **Request settings:**
  - effort `medium`, set explicitly;
  - adaptive thinking, which is always on for Opus 5.5, so no `thinking` field is sent;
  - top-level `cache_control` for prompt caching;
  - `max_tokens` 16000;
  - server-side fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`).
- **History is text only.** The browser sends back only the text of earlier replies. The API allows removing every thinking block from a history, and the instructions-plus-records prefix stays byte-identical each turn, so the cache holds and the history check passes.
- **The briefing** is the reply to an empty conversation. The API opens with a fixed user turn ("Start with the briefing."), because a conversation must start with a user message.
- **Answers are checked twice.**
  - The schema limits their shape: types, options, columns.
  - `answersFromChat()` in the web checks what only the records can tell, such as whether a Member id exists. It drops anything else, and that becomes a gap.
- **Request size:** the JSON body limit goes up from Express's default of 100 kB to 2 MB, because the records of a large Organization can be bigger than that.

## Task list

### Phase 1: API

- [x] Task 1: Question shapes in the shared package
- [x] Task 2: The Claude provider, settings and availability
- [x] Task 3: Chat replies, streamed
- [x] Task 4: Answers from a finished conversation

### Checkpoint A: the API is done

- [x] `npm test -w api -- src/drafting` passes, and so do typecheck and build. No test calls the network.

### Phase 2: Web

- [x] Task 5: Checking Claude's answers
- [x] Task 6: Reading the stream
- [x] Task 7: The chat dialog
- [x] Task 8: Draft with Claude beside Content

### Checkpoint B: the flow works on a throwaway page

- [x] Briefing, questions, Finish, preview, Back to chat, Fill in, and both warnings work with a fake stream.

### Phase 3: Docs and a real run

- [x] Task 9: ADR 0012 and the docs
- [x] Task 10: One real conversation per category, with your OK

### Checkpoint C: complete

- [x] All success criteria in the spec are met. The spec delta is marked implemented and folded into the spec, now V2.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A gateway behind `ANTHROPIC_BASE_URL` rejects the fallback beta or the effort parameter | Medium: the chat fails on that install | Errors are shown in plain words. If it happens, a setting to turn the fallback off is a small follow-up. |
| A reverse proxy buffers the stream | Medium: the reply arrives all at once | `X-Accel-Buffering: no`, and a note in `deployment.md` under "Using another proxy". |
| Claude puts a guess into an answer | High: an invented fact in a draft | The instructions forbid it. The schema allows empty answers. The preview shows the draft before Fill in, and the Member still reads and confirms as today. |
| The structured-output schema can't express a question type | Medium | Task 4 starts by building the schema for all eight types and running it through the SDK's checks. If a type can't be expressed, it falls back to a string that `answersFromChat()` parses. |
| Cost of a long chat | Low | 50 Member messages of 4,000 characters at most. The cached prefix keeps each turn cheap. |

## Open questions

None.

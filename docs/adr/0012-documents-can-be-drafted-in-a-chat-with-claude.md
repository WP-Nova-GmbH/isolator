# 12. Documents can be drafted in a chat with Claude

Date: 2026-12-16
Status: accepted

## Context

[ADR 0011](0011-documents-are-drafted-from-records-and-questions.md) drafts a Document from the Organization's records and a questionnaire, and keeps every record inside the install. Trying it showed two problems. The questions come as one long form, and nothing explains what the Document is for or what an auditor looks for in it. A Member who is new to ISO/IEC 27001 can't tell what a good answer looks like.

A conversation can do what the form can't. It can explain the Document first, ask for one fact at a time, and ask again when an answer is vague. That needs a language model, and a language model outside the install means sending records out of it.

We looked at signing in with ChatGPT, so that each Member would use their own plan. OpenAI offers that on its own only to apps that run on the user's computer. A server that several Members share counts as a hosted app, and needs OpenAI's approval first.

## Decision

- **Draft with Claude, beside Draft from records.** Both buttons sit beside Content, in the same places and under the same rules, so the two ways can be compared on the same kinds.
- **Claude fills in the answers, and the templates write the text.** Claude first explains the Document: what it is for, what an auditor looks for, what the records already cover and what is missing. Then it asks the kind's questions in a conversation. When the Member presses Finish, the API asks Claude for the answers in a JSON schema built from the kind's questions. The browser then checks every value against the questions and the records, and drops what doesn't fit: a Member who isn't in the records, an option that isn't offered, a malformed date. The kind's template writes the draft from what is left, as Draft from records does. So ADR 0011's rules still hold: our own wording, German terms from one list, gaps instead of guesses, and the same answers giving the same text. What Claude writes in the chat never goes into a Document.
- **The install's API key is the only switch.** `ANTHROPIC_API_KEY` turns the chat on. `ANTHROPIC_BASE_URL` sends the requests to a gateway that speaks the Claude Messages API instead of to Anthropic. `ANTHROPIC_MODEL` names the model, `claude-opus-5-5` unless set. The key stays on the server, and the browser only learns whether the chat is offered. Without a key the button doesn't show, the API's chat routes answer 404, and nothing leaves the install. There is no switch per Organization.
- **Only what the Document needs is sent, and only while a Member chats.** That is the Organization's name, the records the kind's template needs, the kind's questions with their prefilled answers, and the conversation. The records are the ones the questionnaire loads, which include Members' names. Files, Evidence, the Audit trail, other kinds' records and other Organizations' data are never sent. The browser sends the records it loaded through the API's endpoints, which are scoped by Organization, so a Member can only send what they could already read. The API passes them on to Claude without storing them.
- **Nothing is kept.** There is no table and no migration. Messages, records and answers are never logged; a failed request logs only its status and Anthropic's request ID. The conversation lives in the dialog and is gone when it closes. Answers are still not stored, as in ADR 0011.
- **The instructions are ours, and live in the API.** They tell Claude to state only facts the Member gave or the records show, and to leave an answer empty when unsure, so the draft shows a gap. Claude must never quote ISO/IEC 27001 or 27002 or a national edition, and must stay on the Document. It may offer common practice, but only as a suggestion the Member can accept or refuse.
- **A chat has limits.** It allows 50 messages from the Member, of up to 4,000 characters each. Requests use Anthropic's server-side fallback model when the main one refuses. A refusal that still comes back, or any other failure, shows as one plain sentence, and the conversation stays.
- **Only Administrators and Editors** can use it, as for any other change.

This changes ADR 0011's first decision, "a questionnaire, not a chat bot or AI", and its rule that records never leave the install. Both now hold for every install without an API key, and for Draft from records everywhere.

We rejected signing in with ChatGPT, for the reason above. We rejected letting Claude write the Document text: it would bring back what ADR 0011 avoids, namely wording close to the standard, a different text each time, text tests can't check, and facts nobody gave. We rejected replacing the questionnaire with the chat: we want to compare the two, and an install without a key still needs a way to draft. We rejected a switch per Organization for now, because it needs a schema change. We rejected keeping conversations, which would be a second record of personal data to protect and erase. We rejected calling Claude from the browser, which would hand the key to every Member. We rejected having the API load the records itself, which would need a second copy of how the browser loads and shapes them.

## Consequences

- On an install with a key, an Organization's records leave the install while a Member uses the chat, and every Organization on that install can use it. Members' names are personal data, so whoever runs the install needs a data processing agreement with Anthropic, or with whoever runs the gateway they set. [docs/deployment.md](../deployment.md) says what is sent.
- Each turn of a chat costs money on the account the key belongs to. Isolator doesn't show usage or cost.
- A draft can still be wrong where the Member said something wrong. The Member still reads and confirms it, and gaps still block Confirmation.
- Claude's replies differ from one run to the next. Tests use a fake client, so the instructions themselves are only checked by real conversations, one per category of kinds.
- Replies stream to the browser as Claude writes them. A proxy in front of Isolator must pass them on without buffering, and allow a response to take a few minutes. Caddy does both as configured.
- The API accepts JSON bodies of up to 2 MB, up from 100 kB, because a chat carries the records the dialog loaded.
- Amazon Bedrock, Google Vertex AI and Microsoft Foundry need clients of their own and aren't supported, except through a gateway that speaks the Claude Messages API.

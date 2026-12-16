# 11. Documents are drafted from records and a questionnaire, and gaps block Confirmation

Date: 2026-12-16
Status: accepted, with its first decision changed by [ADR 0012](0012-documents-can-be-drafted-in-a-chat-with-claude.md)

## Context

The Readiness checklist asks for 23 Documents: 10 the standard requires and 13 Isolator expects. Each one used to start as an empty text field, while much of what it should say is already in Isolator: the sites in the asset register, the Suppliers, the SoA, the Members and the Risk assessments. Some facts can't be read from any record, such as what the Organization does or which issues it faces, so they have to be asked.

A draft that guesses a fact it doesn't know ends up in a confirmed Document an auditor reads. A placeholder left in by mistake does too.

Isolator is self-hosted, and an Organization's records must not leave the install.

## Decision

- **A questionnaire, not a chat bot or AI.** Each kind of Document with a draft has a template: a few fixed questions and a function that writes the text from the Organization's records, the answers and the day's date. The function reads nothing else, not even the clock, so the same input always gives the same draft, which tests can check. It runs in the browser, and nothing is sent to an outside service. ([ADR 0012](0012-documents-can-be-drafted-in-a-chat-with-claude.md) adds Draft with Claude beside it, on installs that set an API key: a chat fills in the answers to the same questions, and the same templates write the text.)
- **Our own wording, in English and German.** The templates are written for Isolator. They never quote or closely paraphrase ISO/IEC 27001 or 27002, or a national edition. German terms come from one list (`apps/web/src/lib/drafts/terms.ts`), so the same thing always has the same name. The questions stay in English, like the rest of the interface.
- **Records are copied as text.** A draft holds names, counts and dates as they were on the day it was drafted, and says so. A Document never changes when a record changes; its next version can be drafted again.
- **Answers are not stored.** Drafting again asks again. The saved text is the record, and to the API and the Audit trail a drafted version is the same as one typed in.
- **Gaps instead of guesses.** Where neither a record nor an answer gives a fact, the draft writes a gap: `[[TODO: what is missing]]`, in the draft's language. Template text may suggest common practice, worded as a suggestion to keep or delete, but never states a fact about the Organization.
- **Gaps block Confirmation of any Document.** The API refuses to confirm a version whose text contains the marker `[[TODO:`, whether the text was drafted, typed or pasted, and says how many gaps are left. The marker and its count live in `@isolator/document-kinds`, which the API and the web app share.
- **One way in: Draft from records, beside Content.** The button shows on the New Document page and in the Edit dialog of a draft version, whenever the chosen kind has a draft. It opens a dialog, and Fill in puts the text into the form; nothing is saved until the Member saves. When Content already has text, the dialog warns that Fill in replaces it. A confirmed version has no button: the Member starts a new version first.
- **Table rows are written as blocks.** Content is plain text, not shown in a fixed-width font, so a question with rows (exclusions, interested parties, objectives) writes each row as a list item followed by indented, labelled lines, never as columns lined up with spaces.

We rejected a chat bot or AI assistant for now: it needs an outside service or a model in the install, gives a different draft each time, can't be tested the same way, and could state facts nobody gave it. It can later suggest answers to the same questions. We rejected storing answers, which needs new tables and makes the answers a second record to keep in step with the text. We rejected marking drafted versions in the database and blocking only those: a placeholder pasted or typed in is just as wrong in a confirmed Document, and the marker needs no stored data. We rejected keeping drafts live, linked to the records they came from, because a confirmed Document must not change after it is confirmed. We rejected a Draft action in the ⋯ menu, where every action saves at once, and a button in the page header, which would need a second way in on the New Document page.

## Consequences

- Each kind's draft is a template in `apps/web/src/lib/drafts/kinds/`, registered in `DRAFT_KINDS`. All 23 kinds the Readiness checklist asks a Document for have one, and a test fails when a checklist row has a kind without a template.
- A Member who writes `[[TODO:` on purpose can't confirm until it is gone. Text written by hand almost never contains it.
- The German ships without a separate language review, so its terms are kept in one list where they can be corrected in one place.
- Figures for a past period would need stored history. Drafts count dated records for the period asked for and take everything else as of the day drafted, and say which is which.
- The records a draft needs load through the frontend route `/drafts/:kind`, from the API's existing endpoints. No new endpoint or table was added; the Tasks list gained `doneAt`, which the database already kept, and the Suppliers list gained each review's date and outcome, so a period's reviews take two requests, for active and ended Suppliers, whatever their number.
- Prefilled answers are suggestions in English, like the dialog. Where a suggestion is left as it was, the monitoring plan, the communication plan, the resource plan and the internal audit report write it in the draft's language; elsewhere it stays as the Member sees it, to change in the text.

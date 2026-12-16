# Spec: Document drafts — V2

Status: implemented

V2 folds in [Draft a Document in a chat with Claude](SPEC-document-drafts-chat.md): **Draft with Claude**, a chat that fills in the same questions. The delta keeps the details.

## Objective

The Readiness checklist asks for 23 Documents: 10 the standard requires and 13 Isolator expects. Today each one starts as an empty text field. This feature lets a Member start any of them from a **draft**. Isolator writes the draft from three sources:

1. **The Organization's records:** Members and Roles, owners, risk criteria, risks, the SoA, assets, Suppliers, Incidents, Nonconformities, Tasks and Risk assessments.
2. **A short questionnaire:** facts Isolator can't read from records, such as the organization's context or its objectives.
3. **A template in Isolator's own wording**, in English or German.

The Member reads and edits the draft, saves it as a Document version, and confirms it as today. Isolator never confirms anything itself. Where neither records nor answers supply a fact, the draft says so with a visible **gap** instead of guessing, and a version with gaps can't be confirmed.

V1 had no chat bot and no AI (see [Decisions](#decisions)). V2 adds [Draft with Claude](#draft-with-claude-v2) beside the questionnaire, on installs that set an API key.

### Users

- **Editor or Administrator:** drafts, edits and saves Documents.
- **Reviewer:** confirms them, as today.
- **Auditor:** reads them, as today. The Auditor never sees the questionnaire.

### User stories

1. Creating a Document of one of the 23 kinds, I choose **Draft from records**, answer a few questions, pick English or Deutsch, and get the title and content filled in. I can edit both before I create the Document.
2. A Document's latest version is a draft, and its records have changed, for example a new Member. I open Edit and choose **Draft from records** beside Content again. The dialog warns that it replaces the content, and Fill in replaces it.
3. A confirmed Document is out of date. I start a new version as today, then draft it from records.
4. A version still has gaps. **Confirm** is refused and tells me how many gaps are left. The Document page shows the count.

## Decisions

These come from the review before this spec, on 2026-12-16.

| Decision | Choice | Why |
|---|---|---|
| How facts Isolator can't read are collected | **A questionnaire**, with fixed questions per kind in a dialog | It works offline and self-hosted, needs no outside service, gives the same draft for the same input, and can be tested. V2 adds a chat with Claude that answers the same questions; the templates still write the text. |
| Draft language | **English and German** | The target customers are German mid-sized businesses. The questions themselves stay English, like the rest of the interface. |
| V1 scope | **All 23 kinds** on the Readiness checklist | Every Required and Expected row can start from a draft. |
| Gaps | **`[[TODO: …]]` blocks Confirmation of any Document version**, whether drafted, typed or pasted | No placeholder can end up in a confirmed Document an auditor reads. The marker is unusual enough that text written by hand almost never contains it, and no stored data is needed to tell drafted versions apart. |
| German review | **No separate language review.** The German ships after the normal code review. | Faster. The cost is a higher risk of awkward or unusual terms, so the templates take their German terms from one shared list (see [Draft content](#draft-content)). |
| Figures in reports | **Dated where possible.** Records that carry dates are counted for the chosen period; everything else is taken as of the day drafted, and the draft says which is which. | Exact figures for any past period would need stored history: new data and an ADR. Deferred. |
| Delivery | **Four batches**, each committed on the `document-drafts` branch after you review it (see [Delivery](#delivery)) | 23 kinds in two languages is too much text to review at once. |
| Where a draft starts | **A Draft from records button beside Content**, on the New Document page and in the Edit dialog of a draft version. Decided while planning, on 2026-12-16 | One way in for both pages, and the draft lands in a form, since nothing is saved until the Member saves. The ⋯ menu is for closing, ending or deleting a record, and every action there saves at once. A button in the page header would need a second way in for the New Document page. |

These decisions are hard to reverse, so they get [ADR 0011](../docs/adr/) as part of this work.

## Behavior

### Where drafting is offered

There is one **Draft from records** button, beside the Content field, wherever Content can be edited and the chosen kind has a draft:

- **New Document page:** the button appears once such a kind is chosen, and goes away if the kind changes to one without a draft.
- **Edit dialog of a Document whose latest version is a draft:** the draft dialog opens on top of the Edit dialog. When Content already has text, it warns that Fill in replaces it.
- **Confirmed version:** Content is read-only, so there is no button. The Member starts a new version first, as today.

### The dialog

The dialog follows the design system's FormDialog: Cancel and Fill in.

- **Language:** English or Deutsch. English is the default.
- **Questions:** 0 to 8 per kind. Each question is one of these types:
  - short text, long text, a list of lines, a choice, yes/no, a date, or a Member;
  - a **table**: rows of the same few fields, which the Member can add to and remove. Examples are objectives, planned audits and the communication plan. Rows can be prefilled, such as one row per Member for competence.
  - Where records can answer, the question is prefilled, for example the sites from asset locations.
  - Every question can be left empty, which becomes a gap.
- **Fill in:** puts the drafted text into the Content field. It also sets the Title if the Title is empty, using a title in the chosen language.
  - Nothing is saved: the Member still clicks Create Document or Save changes. To the API and the Audit trail this is the same as typing the text by hand.
- **Answers are not stored.** Drafting again asks again. The saved text is the record.

### Draft with Claude (V2)

On an install with `ANTHROPIC_API_KEY`, a **Draft with Claude** button sits beside Draft from records, under the same rules. In a chat, Claude first explains the Document, then asks for the missing facts one at a time. Finish turns the conversation into answers to the kind's questions, the browser checks them against the questions and records, and the kind's template writes the draft, so the same answers give the same text as the questionnaire. Nothing is stored. See [Draft a Document in a chat with Claude](SPEC-document-drafts-chat.md) and [ADR 0012](../docs/adr/0012-documents-can-be-drafted-in-a-chat-with-claude.md).

### Draft content

- **Format:** plain text, as Documents are today. Numbered headings, short paragraphs, and lists with `-`.
  - A table's rows are written as blocks of labelled lines, one block per row: `- Objective: …` followed by indented `Measure: …` and so on.
  - There are no columns lined up with spaces: Content isn't shown in a fixed-width font, so they wouldn't line up.
- **Records are copied as text** (names, levels, counts, dates). A Document never changes when records change; the next version can be drafted again.
- **The draft states its own basis** where it matters. For example, a performance report names the period and the date the figures were taken.
- **Gaps** take the form `[[TODO: what is missing]]`, in the draft's language: `[[TODO: Was fehlt]]` in German. The `TODO:` marker is the same in both languages, so the API can find it.
- **Never invented:** the draft contains no fact about the Organization that isn't in a record or an answer. Template text may suggest common practice, worded as a suggestion to keep or delete: it starts “Suggestion, keep or delete:” (“Vorschlag, behalten oder löschen:”).
- **German terms come from one list** (`terms.ts`): the established words German ISMS documents use, such as Risikoeigentümer or Erklärung zur Anwendbarkeit. Every German template uses that list, so the same thing is always called the same. Terms are single words or short names. Sentences and control titles are never taken from DIN EN ISO/IEC 27001.

### Figures for a period

The performance report and the management review report on a period the Member chooses, 12 months back from today by default.

- **Counted for the period**, because their records carry dates:
  - Incidents, by `occurredOn` and when they were closed;
  - Nonconformities, by `foundOn` and when they were closed;
  - Tasks done, by `doneAt`;
  - Supplier reviews, by `reviewedOn`, including those of Suppliers ended since;
  - Risk assessments, by when they were completed. The Risk assessment list gives a completed one only its completion date, so one still in progress is named as of the day drafted, with the day it started;
  - Evidence, by when it expired, if that is before the day drafted.
- **As of the day drafted:** risks by band and above the threshold, overdue Tasks, overdue Supplier reviews, the SoA, and scan results. The draft says so. For risks it also quotes the latest completed Risk assessment, which is a dated snapshot of the register.
- **Two small API additions:** the Tasks list returns `doneAt`, and the Suppliers list returns each Supplier's reviews (date and outcome). The database already keeps both. Nothing else changes in the API's responses.

### Confirmation

- `POST /documents/:id/confirmations` is refused with 409 while the latest version contains `[[TODO:`. The message says how many gaps are left.
- The Document page shows the gap count next to the Confirmation card.
- This applies to every Document, including pasted text. A Document without the marker behaves exactly as before.

### Readiness checklist

Unchanged. A drafted Document is Drafted, and a confirmed one is Done.

## The 23 kinds

| Ref | Kind | Records it draws on | Questions it asks |
|---|---|---|---|
| 4.1 | Organizational context (`organization_context`) | Organization name; asset types and counts; asset locations; number of Suppliers and the critical ones | What the organization does; internal issues; external issues; whether climate change is a relevant issue, and why |
| 4.2 | Interested parties (`interested_parties`) | Suppliers, marked where they handle personal data | Customers and their security expectations; staff; owners; authorities; others; which of their requirements the ISMS addresses; climate-related requirements, if any |
| 4.2 | Legal requirements (`legal_requirements`) | Suppliers that handle personal data; whether A.5.31 applies in the SoA | Laws and regulations that apply, such as data protection or sector rules; contractual security obligations; certifications customers require; who keeps the list current, and how often |
| 4.3 | Scope (`scope`) | Organization name; asset locations (not addresses, which are a server’s IP address or hostname); assets by type; Suppliers as interfaces and dependencies | Legal entities covered; sites, prefilled from asset locations; units and processes in scope; exclusions and the reason for each |
| 4.4 | Process overview (`process_overview`) | The ISMS processes as Isolator runs them, with owners where recorded: risk assessment and its next due date, the SoA, Documents, Incidents, Nonconformities, Supplier reviews, internal audit and management review | Who owns each process; business processes the ISMS interacts with |
| 5.2 | Information security policy (`information_security_policy`) | Organization name; titles of the scope and objectives Documents, if any | Who signs it for top management; how it reaches staff; which interested parties receive it; review interval |
| 5.3 | Roles and responsibilities (`roles`) | Members and their Roles; risk owners; asset business and technical owners; SoA entry owners; Supplier owners | Who leads the ISMS; who reports ISMS performance to top management; who top management is; deputies |
| 6.1.1 | Risks and opportunities (`risks_and_opportunities`) | Titles of the context and interested-parties Documents, if any; risks above the acceptance threshold | Opportunities for the ISMS; risks to the ISMS itself; actions planned, and how their effect is checked |
| 6.1.2 | Risk assessment methodology (`risk_assessment_methodology`) | Risk criteria: the names of the likelihood and impact levels and the acceptance threshold; 1–5 × 1–5 scoring and its bands; risk owners and their Confirmations; assessment cadence and the next due date | Who runs assessments; what counts as a significant change that triggers an extra one |
| 6.1.3 | Risk treatment methodology (`risk_treatment_methodology`) | The four treatment options; rating after treatment; the risk owner's Confirmation as approval and acceptance; the comparison with Annex A through the SoA; Tasks as treatment actions | Who may accept a residual risk above the threshold; how treatment progress is reviewed |
| 6.2 | Information security objectives (`objectives`) | Risks above the threshold and open Nonconformities, as candidates; Members as owners | Per objective: the objective, measure, target, owner, due date, resources, and how it's evaluated |
| 6.3 | ISMS change plan (`change_plan`) | — | How changes to the ISMS are identified and approved; how each is planned; changes planned now |
| 7.1 | Resource plan (`resource_plan`) | Members by Role; owners | Time set aside for ISMS roles; budget; tools; outside support |
| 7.2 | Competence records (`competence`) | Members, their Roles and what they own | Competence each role needs; per person, how it's shown (training, certificate, experience); planned training |
| 7.3 | Awareness records (`awareness`) | Members; whether the information security policy is in force | How staff learn the policy; the last and next awareness session; how attendance is recorded; topics |
| 7.4 | Communication plan (`communication_plan`) | Owners of risks, Incidents and Nonconformities | What, when, with whom, how and who, as a table with suggested rows to keep or delete |
| 7.5.3 | Document control (`document_control`) | How Isolator keeps Documents: versions, Confirmations, withdrawal and the Audit trail; who can read and change, from the Roles | Documents of outside origin and where they are kept; retention periods; documents kept outside Isolator |
| 9.1 | Monitoring and measurement plan (`monitoring_plan`) | What Isolator already tracks: risks above the threshold, overdue Tasks, expiring Evidence, Supplier reviews, open Incidents and Nonconformities, and failing scan checks where assets are scanned | Per measure: who measures, when, and who analyses it, and when; any further measures |
| 9.1 | Performance report (`performance_report`) | For the chosen period: risks by band and above the threshold; Tasks done and overdue; Incidents; Nonconformities; Supplier reviews due and overdue; expired Evidence; failing scan checks | The period; the conclusion |
| 9.2.2 | Internal audit programme (`audit_programme`) | Members as possible auditors; the scope Document's title; dates of earlier internal audit reports; open Nonconformities | How often audits run; the planned audits (date, area, auditor); audit criteria; how objectivity is kept; who receives the results |
| 9.2.2 | Internal audit report (`internal_audit_report`) | The scope and programme Documents' titles; Nonconformities found in internal audits. "Where it was found" is free text, so the findings are prefilled with the Nonconformities whose text mentions an audit. The Member edits that list; a finding that is only an observation names no Nonconformity. | Date; auditor; areas audited; criteria; findings; conclusion |
| 9.3 | Management review (`management_review`) | The review's inputs: Nonconformities and corrective actions; the latest performance figures; the latest internal audit report; the objectives Document; the latest Risk assessment and open treatment Tasks; Incidents; Supplier reviews | Date; the period; participants; what came of the previous review's decisions; changes in context and interested parties; feedback from interested parties; how far the objectives were met. The decisions on improvements, changes and resources are not asked. They are always gaps, which the Member fills in in the text once management has decided. |
| 10.1 | Improvement plan (`improvement_plan`) | Open Nonconformities and their Tasks | Improvement initiatives (what, owner, due date); how improvement is tracked |

Kinds outside these 23, such as the Annex A policies, offer no draft in V1.

## Tech stack

Unchanged:

- **Web:** React 19, React Router 8 data routers, TypeScript, Vite, Vitest.
- **API:** NestJS, Drizzle, Postgres.
- **Shared catalog:** `@isolator/document-kinds`.

No new dependencies. Templates are plain TypeScript functions; there is no template engine.

## Commands

```
Typecheck:   npm run typecheck
Test (all):  npm test
Test (web):  npm test -w web -- src/lib/drafts
Test (api):  npm test -w api -- src/documents
Build:       npm run build
Dev:         npm run dev        # needs Clerk keys in apps/api/.env
```

`npm run lint` runs, but no workspace defines a lint script yet.

## Project structure

```
apps/web/src/lib/drafts/
  types.ts              Question, Answers, DraftRecords, DraftTemplate, Language
  gaps.ts               gap(what), which writes the marker around text in the draft's language
  terms.ts              the German terms every German template uses
  period.ts             what falls in a reporting period, and what is as of today
  records.ts            loads the records a kind needs through existing endpoints
  index.ts              registry: DraftTemplate by DocumentKind
  kinds/<kind>.ts       one module per kind: its questions and its en and de drafts
  drafts.test.ts        rules every template must follow
  kinds/<kind>.test.ts  what each kind draws from records and answers
packages/document-kinds/src/index.ts             GAP_MARKER and countGaps(), shared by the web and the API
apps/web/src/routes/draft-records.ts             the drafts/:kind loader: records through existing endpoints
apps/web/src/components/draft-dialog.tsx         the questionnaire dialog
apps/web/src/components/document-fields.tsx      Draft from records beside Content, on both pages
apps/web/src/routes/document-detail.tsx          the gap count on the Confirmation card
apps/api/src/documents/documents.service.ts      confirm() refuses a version with gaps
apps/api/src/documents/documents.test.ts         tests for that
apps/api/src/tasks/tasks.service.ts              the Tasks list returns doneAt
apps/api/src/suppliers/suppliers.service.ts      the Suppliers list returns each review's date and outcome
docs/adr/0011-documents-are-drafted-from-records-and-questions.md
docs/design-system.md                             DraftDialog in the components table
GLOSSARY.md                                       Draft and gap, on the Document entry
```

## Code style

One module per kind. Questions are English, like the interface; the draft is in the chosen language. Records are typed, and a missing fact becomes a gap.

```ts
// apps/web/src/lib/drafts/kinds/roles.ts
import { gap } from '../gaps';
import type { DraftTemplate } from '../types';

export const roles: DraftTemplate = {
  kind: 'roles',
  needs: ['members', 'soa', 'risks', 'assets', 'suppliers'],
  questions: [
    { id: 'lead', type: 'member', label: 'Who leads the ISMS?' },
    { id: 'reporting', type: 'member', label: 'Who reports ISMS performance to top management?' },
  ],
  title: { en: 'Roles and responsibilities', de: 'Rollen und Verantwortlichkeiten' },
  draft: {
    en: ({ records, answers }) =>
      [
        '1. ISMS lead',
        answers.lead ?? gap('who leads the ISMS'),
        '',
        '2. Risk owners',
        ...records.riskOwners.map((owner) => `- ${owner.name}: ${owner.risks.join(', ')}`),
      ].join('\n'),
    de: ({ records, answers }) => [/* the same structure, worded in German */].join('\n'),
  },
};
```

Conventions, as in the rest of the repo:

- Domain terms come from GLOSSARY.md.
- Comments say why, not what.
- Strict TypeScript, no `any`.
- Commit scope is `web` or `api,web`.

## Testing strategy

**Every template (`drafts.test.ts`, Vitest):**

- The registry covers exactly the 23 kinds the Readiness checklist asks a Document for, so the test fails when the checklist changes.
- Each kind drafts in `en` and `de`, without throwing, from empty records and no answers.
  - With no records and no answers, every fact the draft needs is a gap.
  - Every gap uses the marker that `countGaps` finds.
- Drafting is deterministic: the same records and answers give the same text.
- No draft contains `undefined`, `null`, `[object Object]` or an empty heading.

**Each kind (`kinds/<kind>.test.ts`):**

- With fixture records and answers, the facts appear in both languages.
  - Examples: Member names in `roles`, level names and the threshold in `risk_assessment_methodology`.
- With every question answered and the records the kind needs, the draft has no gaps, unless the kind keeps a gap by design, like the management review's decisions.

**API (`documents.test.ts`):**

- Confirming a version that contains `[[TODO:` returns 409 and the gap count.
- Removing the gaps lets the Confirmation through.
- The existing document tests still pass.

**UI:**

- Checked on a throwaway page: the dialog, prefilled answers, the language switch, Fill in into the form, and the replace warning.
- This machine has no Clerk keys, so the signed-in app can't be checked. That limitation is reported with the change.

## Boundaries

**Always:**

- Write every template sentence in Isolator's own words, in English and in German.
- Read records only through the existing endpoints, which are scoped by Organization.
- Leave a gap where a fact is unknown.
- Keep the Member in control: nothing is saved or confirmed by drafting.
- Follow "Pages show, dialogs change".
- Run typecheck, tests and build before each commit.

**Ask first:**

- Any database schema change. None is planned.
- Any new dependency.
- Anything that calls an outside service, including AI. Draft with Claude is settled by the delta; a second provider, or AI anywhere else, still needs asking.
- Changing Confirmation beyond the gap check.
- Storing questionnaire answers.

**Never:**

- Reproduce or closely paraphrase ISO/IEC 27001 or 27002 text, or any national edition. The German wording must never come from DIN EN ISO/IEC 27001.
- Invent facts about the Organization.
- Confirm a version automatically.
- Send Organization data outside the install, except what Draft with Claude sends to the Claude endpoint the install sets, as [Draft a Document in a chat with Claude](SPEC-document-drafts-chat.md) lists.

## Success criteria

1. Each of the 23 kinds offers **Draft from records** beside Content, on the New Document page and in the Edit dialog of a draft version. It is never offered on a confirmed version or for any other kind.
2. The dialog shows that kind's questions, with answers prefilled from records where records hold them. Fill in puts a draft in the chosen language into Content, and into Title if empty, without saving anything.
3. Replacing an existing draft's text asks for confirmation first.
4. Every draft uses the records listed in [The 23 kinds](#the-23-kinds) and marks every missing fact as a gap. A test proves both for each kind and language.
5. The API refuses to confirm a version with gaps (409) and names how many are left. Documents without gaps confirm exactly as before.
6. There are no new tables, migrations, endpoints, dependencies or outside calls. Answers aren't stored. The only changes to API responses are `doneAt` on the Tasks list and the reviews on the Suppliers list.
7. The German and English texts are our own wording. Every German template takes its terms from the shared list. There is no separate language review: the German ships after the normal code review.
8. The performance report and management review count dated records for the chosen period, and say which figures are as of the day drafted.
9. `npm run typecheck`, `npm test` and `npm run build` pass after each batch. ADR 0011, the design system, the glossary and the roadmap are updated.

## Out of scope (deferred)

- **AI assistant** that suggests answers or asks follow-up questions. Taken up by [Draft a Document in a chat with Claude](SPEC-document-drafts-chat.md), which builds on the same questions.
- **French drafts.** They follow with the French interface.
- **Exact figures for any past period.** They need figures recorded over time: stored data and an ADR.
- **Remembering answers** for the next draft. It needs stored data, so an ADR.
- **Documents that update themselves** when records change. A Document is versioned; a new version is drafted instead.
- **Rich text or Markdown rendering**, and exporting a Document to Word or PDF.
- **Drafts for the other Document kinds,** such as the Annex A policies.
- **Creating Nonconformities or Tasks** from audit findings or review decisions.
- **A German interface:** the questions and buttons stay English. It's a separate roadmap item.

## Delivery

Four batches. Each one works on its own, is reviewed by you, and is committed on the `document-drafts` branch before the next starts. The branch goes to main through a pull request when you decide.

| Batch | What it adds |
|---|---|
| 1 | The draft engine: types, gaps, German terms, records loading, the dialog with its table questions, and the button beside Content; the API's gap check; ADR 0011, the design system, glossary and roadmap; and the five 4.x kinds: context, interested parties, legal requirements, scope, process overview |
| 2 | Clauses 5–6: information security policy, roles, risks and opportunities, risk assessment methodology, risk treatment methodology, objectives, change plan |
| 3 | Clause 7: resources, competence, awareness, communication, document control |
| 4 | Clauses 9–10: monitoring plan, performance report with `doneAt` and the period, audit programme, internal audit report, management review, improvement plan |

The registry test from [Testing strategy](#testing-strategy) knows all 23 kinds from batch 1. It lists the kinds still to come as pending, so each batch can turn them on one by one.

## Open questions

None. All four were settled on 2026-12-16; see [Decisions](#decisions).

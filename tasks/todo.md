# Tasks: Document drafts — V1

Spec: [spec/SPEC-document-drafts.md](../spec/SPEC-document-drafts.md). Plan: [tasks/plan.md](plan.md).

Commands:

```
npm run typecheck
npm test -w web -- src/lib/drafts
npm test -w api -- src/documents
npm test -w api -- src/tasks
npm test -w @isolator/document-kinds
npm test
npm run build
```

Before the first task, remove the copy of the standard: `rm /tmp/iso27001.pdf`. No template may be written with it open.

Every kind task (3, 8–11, 14–20, 22–26, 30–35) has the same definition of done. It is listed once here, not repeated in each task:

- The kind drafts in English and German.
- `drafts.test.ts` runs its rules over the kind:
  - it doesn't throw on empty records with no answers;
  - every missing fact is a gap;
  - the same input gives the same text;
  - no `undefined`, `null`, `[object Object]` or empty heading.
- `kinds/<kind>.test.ts` checks two things, in both languages:
  - the fixture facts appear in the draft;
  - with every question answered and the records the kind needs, there are no gaps, except those the kind keeps by design.
- German terms come from `terms.ts`.
- Both texts are our own wording, written from the spec's table, never from the standard.
- The registry turns the kind from `'pending'` into its template.

---

## Batch 1: engine, gap check, clause 4

### Task 1: Gaps block Confirmation

**Description:** Add the gap marker to the shared package. The API refuses to confirm a version that still has gaps, and the Document page shows how many gaps are left. This applies to every Document, not only drafted ones.

**Acceptance criteria:**
- [ ] `@isolator/document-kinds` exports `GAP_MARKER` (`[[TODO:`) and `countGaps(text)`, which counts every marker, English and German.
- [ ] `POST /documents/:id/confirmations` returns 409 while the latest version contains the marker, and names the count: "Fill in the 2 gaps marked [[TODO: …]] before confirming." Once the markers are removed, it confirms as before.
- [ ] On the Document page, a draft with gaps shows the count on the Confirmation card and the Confirm button is disabled. A draft without gaps looks exactly as today.

**Verification:**
- [ ] `npm test -w @isolator/document-kinds`, with countGaps tests: none, one, several, German.
- [ ] `npm test -w api -- src/documents`:
  - new tests for the 409 with the count, and for confirming once the markers are removed;
  - the existing tests still pass.
- [ ] `npm run typecheck`
- [ ] Harness: the Confirmation card with and without gaps.

**Dependencies:** None

**Files likely touched:**
- `packages/document-kinds/src/index.ts`, `src/gaps.test.ts` (in index.ts, because the API's build refuses `.ts` imports inside the package)
- `apps/api/src/documents/documents.service.ts`, `documents.test.ts`
- `apps/web/src/routes/document-detail.tsx`

**Estimated scope:** Medium

### Task 2: The draft engine

**Description:** Types, formatting helpers and the registry every kind plugs into. The rules every template must pass are written here, before there are templates.

**Acceptance criteria:**
- [ ] `types.ts` defines `Language` (`'en' | 'de'`), `Question` and `Answers`:
  - `Question` is a union of eight types: short text, long text, lines, choice, yes/no, date, Member, and table.
  - Every question has an `id`, an English `label`, an optional `hint`, and an optional `prefill({ records, today })`.
  - A table question has columns. Each column is one of the simple types, and the table may be prefilled with rows.
  - `Answers` is typed per question type, so a table answer is a list of rows.
- [ ] `types.ts` also defines `DraftRecords` and `DraftTemplate` (`kind`, `needs`, `questions`, `title`, `draft`). `draft` takes `{ records, answers, today }` and reads nothing else, not even the clock.
- [ ] `gaps.ts`: `gap('who leads the ISMS')` returns `[[TODO: who leads the ISMS]]`. The caller words the text in the draft's language, and `countGaps` finds both languages.
- [ ] `format.ts` has three helpers:
  - numbered headings;
  - `-` lists;
  - table rows as blocks of labelled lines, with an empty cell becoming a gap.
  - There are no space-aligned columns.
- [ ] The registry:
  - `draftTemplate(kind)` returns the template, or `undefined` for a pending kind or one outside the 23;
  - `draftableKinds()` lists the kinds that have a template.
- [ ] `drafts.test.ts`:
  - The registry's kinds equal the Document kinds on the Readiness checklist (`readinessGroups(empty)`): 23, no more and no fewer.
  - The rules from the definition of done above run for every kind with a template.
  - The question ids of each kind are unique, and table columns too.

**Verification:**
- [ ] `npm test -w web -- src/lib/drafts`:
  - the registry test passes with 23 kinds pending;
  - `format.test.ts` covers headings, lists and row blocks with empty cells.
- [ ] `npm run typecheck`

**Dependencies:** Task 1 (`GAP_MARKER`)

**Files likely touched:**
- `apps/web/src/lib/drafts/types.ts`, `gaps.ts`, `format.ts`, `format.test.ts`, `terms.ts`, `index.ts`, `drafts.test.ts`

**Estimated scope:** Medium, many small files

### Task 3: Scope (4.3)

**Description:** The first kind. Scope comes first because it draws most on records, has a prefilled question and a table question, and so tests the engine's shape early.

**Acceptance criteria:**
- [ ] Records:
  - the Organization name;
  - asset locations and addresses;
  - asset counts by type;
  - Suppliers as interfaces and dependencies, with what they provide.
- [ ] Questions:
  - legal entities (lines);
  - sites (lines, prefilled with the distinct asset locations);
  - units and processes in scope (lines);
  - exclusions (table: exclusion, reason).
- [ ] An exclusion without a reason is a gap. No exclusions at all is written as a statement, not a gap.

**Verification:**
- [ ] `npm test -w web -- src/lib/drafts`, plus the definition of done.

**Dependencies:** Task 2

**Files likely touched:**
- `apps/web/src/lib/drafts/kinds/scope.ts`, `kinds/scope.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint A, after tasks 1–3
- [ ] `npm run typecheck` and `npm test` pass
- [ ] You have read the scope draft once in English and in German. Wording problems are cheapest to fix while there is one kind.

### Task 4: Records for a draft

**Description:** Load the records a kind `needs` through the existing endpoints, and shape them into `DraftRecords`. Loading is a frontend resource route, `drafts/:kind`. Shaping is a pure function. Later batches add to both.

**Acceptance criteria:**
- [ ] The `drafts/:kind` loader:
  - fetches only what the kind's `needs` lists, in parallel;
  - in batch 1 those are assets, Suppliers, the SoA, Risk assessments and Documents;
  - answers 404 for a kind with no template.
- [ ] `shapeRecords(raw)`:
  - keeps only active assets and active Suppliers;
  - sorts every list, so the same records always give the same text;
  - derives the distinct sites, the asset counts by type, the Suppliers that handle personal data, and the critical Suppliers (criticality high).
- [ ] The Organization name and the Members come from the app loader, not a second request.

**Verification:**
- [ ] `npm test -w web -- src/lib/drafts` (`records.test.ts`):
  - sites are distinct and sorted;
  - retired assets and ended Suppliers are left out;
  - empty data gives empty records.
- [ ] `npm run typecheck`

**Dependencies:** Task 2

**Files likely touched:**
- `apps/web/src/lib/drafts/records.ts`, `records.test.ts`
- `apps/web/src/routes/draft-records.ts`
- `apps/web/src/main.tsx`

**Estimated scope:** Medium

### Task 5: The questionnaire dialog

**Description:** `DraftDialog` is a FormDialog with a language choice, the kind's simple questions with their prefills, a replace warning, and Cancel and Fill in. Fill in hands `{ title, content }` to its caller. It posts nothing.

**Acceptance criteria:**
- [ ] The dialog shows:
  - Language: English or Deutsch, with English as the default;
  - each simple question as the input its type calls for: Input, Textarea, NativeSelect for choice and yes/no, a date Input, and OwnerSelect for a Member;
  - prefilled answers as values the Member can edit.
- [ ] While records load, the dialog shows a loading state. If loading fails, it shows a FormError and Fill in stays disabled.
- [ ] When the field it fills already has text, the dialog warns that Fill in replaces it.
- [ ] Fill in calls `onFill` with the title and the content in the chosen language, then closes. Cancel changes nothing.

**Verification:**
- [ ] `npm run typecheck`
- [ ] Harness, with Scope and fixture records:
  - the questions render;
  - the sites are prefilled;
  - the language switch changes the result;
  - empty answers become gaps;
  - the replace warning shows.
- [ ] Keyboard: the Tab order follows the visual order, Escape cancels, and focus returns to the button.

**Dependencies:** Tasks 3 and 4

**Files likely touched:**
- `apps/web/src/components/draft-dialog.tsx`
- `apps/web/src/components/question-field.tsx`

**Estimated scope:** Medium

### Task 6: Table questions in the dialog

**Description:** A table question renders as rows of its column inputs, with Add row and a remove button per row. Prefilled rows can be edited and removed.

**Acceptance criteria:**
- [ ] Each row shows its columns with the same inputs as simple questions. Add row appends an empty row, and the remove button removes its own row.
- [ ] Prefilled rows appear. An empty table shows one empty row and a hint, not nothing.
- [ ] The answer reaches the template as a list of rows, in the order shown. Rows left entirely empty are dropped.
- [ ] In a narrow dialog the columns stack, so the table stays readable without scrolling sideways.

**Verification:**
- [ ] `npm run typecheck`
- [ ] Harness, with Scope's exclusions:
  - add, edit and remove rows;
  - an exclusion with no reason becomes a gap;
  - a fully empty row is dropped;
  - check at the tablet and mobile widths.

**Dependencies:** Task 5

**Files likely touched:**
- `apps/web/src/components/question-field.tsx`
- `apps/web/src/components/table-question.tsx`

**Estimated scope:** Small

### Task 7: Draft from records beside Content

**Description:** `DocumentFields` shows Draft from records beside Content when the kind chosen in the form has a template and Content can be edited. That covers the New Document page and the Edit dialog of a draft version. Fill in fills Content, and Title only if Title is empty. This is the entry point decided on 2026-12-16.

**Acceptance criteria:**
- [ ] The button:
  - appears only for kinds with a template, and follows the kind select as it changes;
  - never shows when Content is read-only: a confirmed version, a withdrawn Document, or a Member who can't edit.
- [ ] Fill in sets Content, and sets Title only if Title is empty, using the title in the chosen language. Submitting posts the drafted text exactly as if it had been typed.
- [ ] In the Edit dialog, the draft dialog opens on top and closes back to it. Everything else the Member had typed stays.

**Verification:**
- [ ] `npm run typecheck` and `npm run build`
- [ ] Harness:
  - the New Document page with Scope: Fill in, then check the form data;
  - the Edit dialog of a draft: the warning shows and the text is replaced;
  - a confirmed version shows no button;
  - a Backup policy shows no button.

**Dependencies:** Task 6

**Files likely touched:**
- `apps/web/src/components/document-fields.tsx`
- `apps/web/src/routes/document-new.tsx`, if needed

**Estimated scope:** Small

### Checkpoint B, after tasks 4–7
- [ ] Typecheck, tests and build pass
- [ ] Harness, end to end with Scope: open the dialog, see the prefilled sites, edit the exclusion rows, switch the language, Fill in, draft a second time and see the replace warning
- [ ] Review with you before the remaining kinds, the cheapest point to change the dialog

### Task 8: Organizational context (4.1)

**Acceptance criteria:**
- [ ] Records:
  - the Organization name;
  - asset types with their counts;
  - the sites;
  - the number of Suppliers, with the critical ones named.
- [ ] Questions:
  - what the organization does (long text);
  - internal issues (lines);
  - external issues (lines);
  - whether climate change is a relevant issue (yes/no), and why (long text).
- [ ] The climate section is never left out:
  - if the question isn't answered, it is a gap;
  - if the answer is no, the draft says it isn't relevant and gives the Member's reason.

**Dependencies:** Task 4 (sites, critical Suppliers)

**Files likely touched:** `kinds/organization_context.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 9: Interested parties (4.2)

**Acceptance criteria:**
- [ ] Records: the Suppliers as interested parties, marked where they handle personal data.
- [ ] Questions, as tables of party and requirements where a group can have several parties:
  - customers and their security expectations;
  - staff;
  - owners;
  - authorities;
  - others;
  - which of their requirements the ISMS addresses;
  - climate-related requirements, if any.
- [ ] Each group gets a section. A group with no answer is a gap. "None" counts as an answer and is written as a statement.

**Dependencies:** Task 4

**Files likely touched:** `kinds/interested_parties.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 10: Legal requirements (4.2, A.5.31)

**Acceptance criteria:**
- [ ] Records:
  - the Suppliers that handle personal data, as a hint worded as a suggestion;
  - whether A.5.31 applies in the SoA, which the draft states.
- [ ] Questions:
  - laws and regulations (lines);
  - contractual security obligations (lines);
  - certifications customers require (lines);
  - who keeps the list current (Member);
  - how often (choice: quarterly, every six months, yearly).
- [ ] No law is named unless the Member entered it. A test checks that, with no answers, no specific law appears in the draft.

**Dependencies:** Task 4

**Files likely touched:** `kinds/legal_requirements.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 11: Process overview (4.4)

**Acceptance criteria:**
- [ ] Records: the ISMS processes as Isolator runs them, each saying where in Isolator it is kept:
  - the risk assessment and its next due date;
  - the SoA, with the number of entries and how many apply;
  - Documents, Incidents, Nonconformities and Supplier reviews;
  - internal audit and management review, with the titles of their Documents if any.
- [ ] Questions:
  - the owners (a table prefilled with one row per process: process, owner);
  - the business processes the ISMS interacts with (lines).
- [ ] A process without an owner is a gap. A process with no records yet says "not started yet" and is not left out.

**Dependencies:** Tasks 4 and 6

**Files likely touched:** `kinds/process_overview.ts`, `.test.ts`, `index.ts`, `terms.ts`, `records.ts`

**Estimated scope:** Small

### Task 12: ADR 0011 and the docs

**Acceptance criteria:**
- [ ] `docs/adr/0011-documents-are-drafted-from-records-and-questions.md` records these decisions, with the alternatives not taken:
  - a questionnaire, not a chat bot or AI;
  - templates in our own words, in English and German;
  - answers not stored;
  - records copied as text;
  - gaps block Confirmation of any Document, using the shared marker;
  - the button beside Content as the one way in;
  - table rows as blocks.
- [ ] `docs/design-system.md` adds `DraftDialog` and the table question to the components table, and says where Draft from records appears.
- [ ] `GLOSSARY.md` adds draft and gap to the Document entry.
- [ ] `docs/roadmap.md` shows drafting as in progress, with clause 4 done.

**Verification:**
- [ ] Read through: the terms match GLOSSARY.md, no ISO text is quoted, and the links resolve.

**Dependencies:** Tasks 1–11

**Files likely touched:** `docs/adr/0011-…md`, `docs/design-system.md`, `GLOSSARY.md`, `docs/roadmap.md`

**Estimated scope:** Medium

### Checkpoint C, batch 1 done
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] 5 kinds draft in English and German, and 18 are pending
- [ ] You review it, then it's committed on the `document-drafts` branch: `feat(api,web): draft clause 4 Documents from records`

---

## Batch 2: clauses 5–6

### Task 13: Records for clauses 5–6

**Description:** Add risks, risk criteria and owners to the records, so the policy, roles and risk kinds can draw on them.

**Acceptance criteria:**
- [ ] `needs` gains `risks`, `riskCriteria` and `documents`. Risks are the open ones (`/risks`). Each risk carries:
  - its score and band, with the band from `riskBand()`, never a copy of its limits;
  - whether it is above the acceptance threshold;
  - its owner and its Confirmation.
- [ ] Owners are gathered per Member: the risks, assets (business and technical owner), SoA entries and Suppliers each one owns. Members are grouped by Role.
- [ ] The title of a Document of a given kind, if one exists (scope, objectives, context, interested parties, policy), is available to templates. A withdrawn Document doesn't count.

**Verification:**
- [ ] `npm test -w web -- src/lib/drafts` (`records.test.ts`):
  - bands at each limit;
  - above the threshold, including a score equal to the threshold;
  - owners per Member;
  - a withdrawn Document is ignored.

**Dependencies:** Checkpoint C

**Files likely touched:** `apps/web/src/lib/drafts/records.ts`, `records.test.ts`, `types.ts`, `apps/web/src/routes/draft-records.ts`

**Estimated scope:** Medium

### Task 14: Information security policy (5.2)

**Acceptance criteria:**
- [ ] Records: the Organization name; the titles of the scope and objectives Documents, which the policy refers to by title, or by a gap if there is none.
- [ ] Questions:
  - who signs it for top management (Member);
  - how it reaches staff (long text);
  - which interested parties receive it (lines);
  - the review interval (choice).
- [ ] The commitments are written in our own words and kept short:
  - to meet the applicable requirements;
  - to keep improving the ISMS;
  - to set objectives.
  - The test also checks that the draft isn't a generic policy: it names the Organization and its scope.

**Dependencies:** Task 13

**Files likely touched:** `kinds/information_security_policy.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 15: Roles and responsibilities (5.3)

**Acceptance criteria:**
- [ ] Records:
  - Members and their Roles, with what each Role may do in Isolator;
  - risk owners, asset business and technical owners, SoA entry owners and Supplier owners, each with what they own.
- [ ] Questions:
  - who leads the ISMS (Member);
  - who reports ISMS performance to top management (Member);
  - who is top management (lines);
  - deputies (table: role, deputy).
- [ ] Nothing owned by nobody is hidden: unassigned assets and Suppliers are listed as gaps.

**Dependencies:** Task 13

**Files likely touched:** `kinds/roles.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 16: Risks and opportunities (6.1.1)

**Acceptance criteria:**
- [ ] Records:
  - the titles of the context and interested-parties Documents, as the basis;
  - risks above the acceptance threshold, with ref, title, band and owner.
- [ ] Questions:
  - opportunities for the ISMS (lines);
  - risks to the ISMS itself (lines);
  - actions (table: action, owner, how its effect is checked).
- [ ] The draft keeps risks to the information apart from risks to the ISMS, and says that the former are handled in the risk register.

**Dependencies:** Task 13

**Files likely touched:** `kinds/risks_and_opportunities.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint D, after tasks 13–16
- [ ] Typecheck and tests pass
- [ ] Harness: draft the policy and the roles from fixture records in both languages

### Task 17: Risk assessment methodology (6.1.2)

**Acceptance criteria:**
- [ ] Records:
  - the names of the likelihood and impact levels and the acceptance threshold, from the risk criteria;
  - the 1–5 × 1–5 scoring and the four bands, from `riskBand()`;
  - risk owners and their Confirmations;
  - the yearly cadence and the next due date: `nextDue` is one year after the latest assessment, as `risk-assessments.service.ts` sets it.
- [ ] Questions:
  - who runs the assessments (Member);
  - what counts as a significant change that calls for an extra assessment (long text).
- [ ] Every fact about how Isolator scores risks comes from code or records. A test changes the threshold and the level names in the fixture, and finds the new values in the draft.

**Dependencies:** Task 13

**Files likely touched:** `kinds/risk_assessment_methodology.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 18: Risk treatment methodology (6.1.3)

**Acceptance criteria:**
- [ ] Records:
  - the four treatment options, from `treatmentLabels`;
  - the rating after treatment;
  - the risk owner's Confirmation as approval of the plan and acceptance of what remains;
  - the comparison with Annex A through the SoA;
  - Tasks as treatment actions.
- [ ] Questions:
  - who may accept a remaining risk above the threshold (Member);
  - how treatment progress is reviewed (long text).
- [ ] The draft points to the SoA and the risk register by name, and doesn't copy them.

**Dependencies:** Task 13

**Files likely touched:** `kinds/risk_treatment_methodology.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 19: Information security objectives (6.2)

**Acceptance criteria:**
- [ ] Records, as candidates only: risks above the threshold and open Nonconformities. They are listed under "Candidates from your records" as suggestions to keep or delete. No objective is invented from them.
- [ ] Questions: objectives (table: objective, measure, target, owner, due date, resources, how it is evaluated).
- [ ] With no objectives, the objectives section is one gap. Each empty cell is a gap.

**Dependencies:** Tasks 6 and 13

**Files likely touched:** `kinds/objectives.ts`, `.test.ts`, `index.ts`, `terms.ts`, `records.ts` (open Nonconformities)

**Estimated scope:** Small

### Task 20: ISMS change plan (6.3)

**Acceptance criteria:**
- [ ] No records.
- [ ] Questions:
  - how changes to the ISMS are identified and approved (long text);
  - how each change is planned (long text);
  - changes planned now (table: change, reason, owner, due date).
- [ ] "No changes planned now" counts as an answer and is written as a statement, not a gap.

**Dependencies:** Task 2

**Files likely touched:** `kinds/change_plan.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint E, batch 2 done
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] 12 kinds draft and 11 are pending. The roadmap notes clauses 5–6.
- [ ] You review it, then it's committed on the `document-drafts` branch: `feat(web): draft clause 5–6 Documents from records`

---

## Batch 3: clause 7

### Task 21: Records for clause 7

**Acceptance criteria:**
- [ ] `needs` gains `incidents` and `nonconformities`, all of them (`/incidents`, `/nonconformities`).
- [ ] Owners per Member now also include Incidents, Nonconformities and Documents.
- [ ] `policyInForce`: whether an information security policy Document has a version in force, with that version and the date it was confirmed.

**Verification:**
- [ ] `records.test.ts`: owners across all registers; the policy in force, as a draft only, and withdrawn.

**Dependencies:** Checkpoint E

**Files likely touched:** `records.ts`, `records.test.ts`, `types.ts`, `routes/draft-records.ts`

**Estimated scope:** Small

### Task 22: Resource plan (7.1)

**Acceptance criteria:**
- [ ] Records: Members by Role, and what each owns.
- [ ] Questions:
  - time set aside for ISMS roles (table prefilled with the lead and the owners: role, person, time);
  - budget (short text);
  - tools (lines, prefilled with "Isolator");
  - outside support (lines).
- [ ] A budget with no answer is a gap. The draft never suggests an amount.

**Dependencies:** Task 21

**Files likely touched:** `kinds/resource_plan.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 23: Competence records (7.2)

**Acceptance criteria:**
- [ ] Records: Members, their Roles and what they own.
- [ ] Questions:
  - the competence each role needs (table: role, competence);
  - how each person shows it (table prefilled with one row per Member: person, training or certificate or experience, date);
  - planned training (table: training, who, when).
- [ ] A Member without evidence of competence is a gap, named in the draft.

**Dependencies:** Task 21

**Files likely touched:** `kinds/competence.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint F, after tasks 21–23
- [ ] Typecheck and tests pass
- [ ] Harness: the competence table prefilled with the Members

### Task 24: Awareness records (7.3)

**Acceptance criteria:**
- [ ] Records:
  - the Members;
  - whether the information security policy is in force, with its version and date, or a gap if it isn't.
- [ ] Questions:
  - how staff learn the policy (long text);
  - the last awareness session (date);
  - the next awareness session (date);
  - how attendance is recorded (short text);
  - topics (lines).
- [ ] A last session dated after today, or a next session dated before today, is written as given. The draft never checks dates against the calendar.

**Dependencies:** Task 21

**Files likely touched:** `kinds/awareness.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 25: Communication plan (7.4)

**Acceptance criteria:**
- [ ] Records: the owners of risks, Incidents and Nonconformities.
- [ ] Question: one table (what, when, with whom, how, who), prefilled with suggested rows the Member keeps or deletes:
  - Incident reports, by the Incident owner;
  - Nonconformities, by their owner;
  - risk reviews, by the risk owners;
  - the policy to staff;
  - the management review.
- [ ] Rows the Member deletes don't appear in the draft. Empty cells are gaps.

**Dependencies:** Tasks 6 and 21

**Files likely touched:** `kinds/communication_plan.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 26: Document control (7.5.3)

**Acceptance criteria:**
- [ ] Records:
  - how Isolator keeps Documents: versions, Confirmations, withdrawal and the Audit trail;
  - who can read and who can change, from `roleDescriptions`, with the Members in each Role.
- [ ] Questions:
  - documents of outside origin and where they are kept (table: document, kept where);
  - retention periods (table: record, period);
  - documents kept outside Isolator (lines).
- [ ] The description of how Isolator works matches the code: confirmed versions can't be changed, and the Audit trail is append-only. Name the code each claim comes from in a test comment.

**Dependencies:** Task 21

**Files likely touched:** `kinds/document_control.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint G, batch 3 done
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] 17 kinds draft and 6 are pending. The roadmap notes clause 7.
- [ ] You review it, then it's committed on the `document-drafts` branch: `feat(web): draft clause 7 Documents from records`

---

## Batch 4: clauses 9–10

### Task 27: The Tasks list returns doneAt

**Description:** The only change to an API response in this feature. The database already keeps `tasks.done_at`.

**Acceptance criteria:**
- [ ] `GET /tasks` returns `doneAt`: an ISO timestamp for a done Task, null otherwise. Nothing else in the response changes.
- [ ] The web's `ApiTask` has `doneAt: string | null`.

**Verification:**
- [ ] `npm test -w api -- src/tasks`: a done Task carries `doneAt`, and an open or cancelled one has null.
- [ ] `npm run typecheck`, since the Readiness checklist and the Tasks page still compile.

**Dependencies:** Checkpoint G

**Files likely touched:** `apps/api/src/tasks/tasks.service.ts`, `tasks.test.ts`, `apps/web/src/lib/risks.ts`

**Estimated scope:** Small

### Task 28: Records for clauses 9–10

**Acceptance criteria:**
- [ ] `needs` gains:
  - `tasks`, with `doneAt`;
  - `evidence` (`/evidence`, with `expiresOn`);
  - `supplierReviews`, one `/suppliers/:ref` request per active Supplier, in parallel;
  - `scans`, the failing checks from asset server and repository summaries.
- [ ] Records also hold:
  - Documents by kind, with their dates: earlier internal audit reports, the latest performance report and the objectives;
  - Tasks per Nonconformity and per risk.
- [ ] Audit findings: the Nonconformities whose "where it was found" mentions an audit, case-insensitive, in English or German. This prefills the audit report's findings, and the Member edits it.

**Verification:**
- [ ] `records.test.ts`: reviews gathered from several Suppliers; the audit match ("Internal audit", "internes Audit", and none); Tasks per Nonconformity.
- [ ] Harness: with 30 fixture Suppliers, the dialog loads in reasonable time.

**Dependencies:** Task 27

**Files likely touched:** `records.ts`, `records.test.ts`, `types.ts`, `routes/draft-records.ts`

**Estimated scope:** Medium

### Task 29: The reporting period

**Description:** `period.ts` decides what falls inside a period and what is taken as of today, for the performance report and the management review.

**Acceptance criteria:**
- [ ] `defaultPeriod(today)` runs 12 months back, from the day after the same day a year ago through today, so yearly reports never count a day twice.
- [ ] `inPeriod(date, period)` includes both ends.
- [ ] `periodFigures(records, period, today)` returns two groups.
  - Counted for the period:
    - Incidents that occurred, and Incidents closed;
    - Nonconformities found, and Nonconformities closed;
    - Tasks done;
    - Supplier reviews held;
    - Risk assessments started and completed;
    - Evidence that expired.
  - As of today:
    - risks by band, and risks above the threshold;
    - Tasks overdue;
    - SoA status;
    - failing scan checks;
    - the latest completed Risk assessment, with its date and its count above the threshold.

**Verification:**
- [ ] `npm test -w web -- src/lib/drafts` (`period.test.ts`):
  - records on the first and the last day count, and the day before doesn't;
  - 29 February;
  - an empty period;
  - every figure is right on a fixture.

**Dependencies:** Task 28

**Files likely touched:** `apps/web/src/lib/drafts/period.ts`, `period.test.ts`

**Estimated scope:** Small

### Checkpoint H, after tasks 27–29
- [ ] Typecheck, all tests and build pass, API included
- [ ] Review the period figures with you on a fixture before the reports use them

### Task 30: Monitoring and measurement plan (9.1)

**Acceptance criteria:**
- [ ] Records: what Isolator already tracks:
  - risks above the threshold;
  - overdue Tasks;
  - expiring Evidence;
  - Supplier reviews;
  - open Incidents and Nonconformities;
  - failing scan checks, only where assets are scanned.
- [ ] Question: one table (measure, who measures, when, who analyses, when analysed). It is prefilled with one row per tracked measure, and the Member adds further measures as rows.
- [ ] Each measure says where in Isolator it is read.

**Dependencies:** Task 28

**Files likely touched:** `kinds/monitoring_plan.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 31: Performance report (9.1)

**Acceptance criteria:**
- [ ] Questions:
  - the period, from and to, prefilled from `defaultPeriod(today)`;
  - the conclusion (long text).
- [ ] Records: `periodFigures` for the chosen period.
- [ ] The draft names the period and the drafting date. It keeps the counted figures apart from the figures as of the drafting day, and says which is which. It quotes the latest completed Risk assessment by date.

**Dependencies:** Tasks 28 and 29

**Files likely touched:** `kinds/performance_report.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 32: Internal audit programme (9.2.2)

**Acceptance criteria:**
- [ ] Records:
  - the Members, as possible auditors;
  - the title of the scope Document;
  - the dates of earlier internal audit reports;
  - open Nonconformities, as areas to look at.
- [ ] Questions:
  - how often audits run (choice);
  - planned audits (table: date, area, auditor);
  - audit criteria (long text);
  - how objectivity is kept (long text);
  - who receives the results (lines).
- [ ] Every planned audit is a row. With none, the planned audits are one gap.

**Dependencies:** Task 28

**Files likely touched:** `kinds/audit_programme.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Checkpoint I, after tasks 30–32
- [ ] Typecheck and tests pass
- [ ] Harness: the performance report for the default period and for a chosen one

### Task 33: Internal audit report (9.2.2)

**Acceptance criteria:**
- [ ] Records: the titles of the scope and programme Documents.
- [ ] Questions:
  - the date (date);
  - the auditor (Member);
  - the areas audited (lines);
  - the criteria (long text, prefilled with a reference to the programme by title);
  - the findings (table: finding, Nonconformity ref, prefilled with the matched audit Nonconformities);
  - the conclusion (long text).
- [ ] The draft says that findings are recorded as Nonconformities in Isolator. It never creates one.

**Dependencies:** Task 28

**Files likely touched:** `kinds/internal_audit_report.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 34: Management review (9.3)

**Acceptance criteria:**
- [ ] Records, as the review's inputs:
  - Nonconformities and their corrective Tasks;
  - `periodFigures` for the period;
  - the latest internal audit report, by title and date;
  - the objectives Document;
  - the latest completed Risk assessment and the open treatment Tasks;
  - Incidents;
  - Supplier reviews.
- [ ] Questions:
  - the date (date);
  - the period (from and to, prefilled);
  - the participants (lines);
  - changes in context and interested parties (long text);
  - feedback from interested parties (long text).
- [ ] The decisions on improvements, on changes to the ISMS and on resources are always gaps, three in total. The kind test allows exactly these when everything is answered.

**Dependencies:** Tasks 28 and 29

**Files likely touched:** `kinds/management_review.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 35: Improvement plan (10.1)

**Acceptance criteria:**
- [ ] Records: the open Nonconformities and their Tasks, with owner and due date.
- [ ] Questions:
  - improvement initiatives (table: what, owner, due date);
  - how improvement is tracked (long text).
- [ ] Corrective actions from Nonconformities and the Member's own initiatives are listed separately.

**Dependencies:** Task 28

**Files likely touched:** `kinds/improvement_plan.ts`, `.test.ts`, `index.ts`, `terms.ts`

**Estimated scope:** Small

### Task 36: Finish

**Acceptance criteria:**
- [ ] The registry has no pending kinds left. `'pending'` is removed from its type, so a new checklist row can't slip through without a template.
- [ ] `docs/roadmap.md` ticks the drafting item, and the spec's status is implemented.
- [ ] ADR 0011 still matches what was built. If not, it is amended.

**Verification:**
- [ ] `npm run typecheck`, `npm test` and `npm run build`

**Dependencies:** Tasks 30–35

**Files likely touched:** `apps/web/src/lib/drafts/index.ts`, `types.ts`, `docs/roadmap.md`, `spec/SPEC-document-drafts.md`, `docs/adr/0011-…md`

**Estimated scope:** Small

### Checkpoint J, batch 4 done
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] All 23 kinds draft in English and German
- [ ] You review it, then it's committed on the `document-drafts` branch: `feat(api,web): draft clause 9–10 Documents from records`

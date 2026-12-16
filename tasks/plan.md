# Implementation Plan: Document drafts — V1

Source spec: [spec/SPEC-document-drafts.md](../spec/SPEC-document-drafts.md)

Tasks: [tasks/todo.md](todo.md). All four batches are broken into tasks: 36 in all, with 10 checkpoints.

## Overview

A Member can start any of the 23 Documents on the Readiness checklist from a draft. Isolator builds the draft from the Organization's records, a short questionnaire and a template in its own words, in English or German. Gaps are marked `[[TODO: …]]`, and a version with gaps can't be confirmed.

| Batch | Tasks | What it delivers | Kinds |
|---|---|---|---|
| 1 | 1–12 | The engine: types, gaps, table questions, row formatting, records and the dialog. The button beside Content, the API's gap check, ADR 0011 and the docs. | 5 (clause 4) |
| 2 | 13–20 | Risks, criteria and owners in the records | 7 (clauses 5–6) |
| 3 | 21–26 | Incidents, Nonconformities and the policy in force in the records | 5 (clause 7) |
| 4 | 27–36 | `doneAt` on the Tasks list; the reporting period; Tasks, Evidence, Supplier reviews and scans in the records | 6 (clauses 9–10) |

Each batch ends with typecheck, tests and build, your review, and a commit pushed on main. The tasks of a later batch are checked again at the checkpoint before it, since a batch may teach us something that changes them.

## Architecture decisions

- **Drafting runs in the browser.** Templates are plain TypeScript functions in `apps/web/src/lib/drafts/`.
  - They are pure: `draft({ records, answers, today })` returns text and reads nothing else, not even the clock.
  - So the same input always gives the same text, and every kind can be tested with fixtures and no API.
- **The gap marker is shared.** `GAP_MARKER` and `countGaps()` live in `@isolator/document-kinds`, which both apps already use.
  - The API's 409, the web's gap count and the template tests all count the same way.
  - `gap(language, what)`, which writes a marker in German or English, stays in the web.
- **Records load through a frontend resource route.**
  - `drafts/:kind` is a loader with no page. It calls the existing, Organization-scoped endpoints that the kind `needs`, and shapes the results into `DraftRecords`.
  - The dialog loads it with `useFetcher().load()`.
  - It adds no API endpoint. Members and the Organization name come from the app loader.
  - Each batch adds what its kinds need (see the table above). Shaping is a pure function in `records.ts` with unit tests.
- **Facts about Isolator come from its code.** Bands come from `riskBand()`, treatment options from `treatmentLabels`, Role rights from `roleDescriptions`, and the yearly assessment cadence from `risk-assessments.service.ts`. Templates import them and never copy them, so the methodology a draft describes is the one Isolator runs.
- **Eight question types, one of them a table.** Six kinds ask the same few fields several times: objectives, competence, communication, the monitoring plan, the audit programme and improvement initiatives. So the table question is built in batch 1 (Tasks 2 and 6), and scope's exclusions and the process owners already use it.
  - Prefilled rows are how drafts make suggestions, for example a row per Member, or suggested communication rows. The Member keeps or deletes each one.
  - In the text, a table's rows are blocks of labelled lines, never columns lined up with spaces. Content isn't shown in a fixed-width font.
- **One dialog for every kind.** `DraftDialog` uses only components we already have: Input, Textarea, NativeSelect and OwnerSelect. Fill in hands `{ title, content }` to the form beside it. Nothing is posted, and the answers die with the dialog.
- **The registry knows all 23 kinds from day one.**
  - `DRAFT_KINDS` maps each kind to its template or to `'pending'`.
  - A test compares those kinds with the Readiness checklist's kinds.
  - Task 36 removes `'pending'` once all 23 kinds have templates.
- **German terms in one place.** `terms.ts` exports one object. German templates use `t.riskOwner`, never a word typed in place.
- **The reporting period is one function.** `periodFigures()` in `period.ts` serves both the performance report and the management review. It keeps what is counted for the period apart from what is as of the drafting day.

## Dependency graph

```
@isolator/document-kinds: GAP_MARKER, countGaps                 (1)
   ├── API confirm() 409; gap count on the Document page         (1)
   └── lib/drafts: types, gap(), format, terms, registry          (2)
          ├── scope                                               (3)
          ├── records.ts + drafts/:kind loader                    (4)
          │      ├── + risks, criteria, owners                    (13) ── kinds 5–6 (14–20)
          │      ├── + Incidents, NCs, policy in force            (21) ── kinds 7   (22–26)
          │      └── + Tasks (doneAt), Evidence, reviews, scans   (28) ── kinds 9–10 (30, 32, 33, 35)
          │                    ▲                          │
          │      API: GET /tasks returns doneAt (27)       └── period.ts (29) ── 31, 34
          └── DraftDialog (5) ── table questions (6) ── button beside Content (7)
                 └── the other clause 4 kinds (8–11) ── ADR 0011 and the docs (12)
```

Implementation follows the numbers. Kinds within a batch don't depend on each other: they share only `index.ts` and `terms.ts`, which makes them easy to merge but not worth running in parallel.

## Task list

### Batch 1: engine, gap check, clause 4
- [x] 1 Gaps block Confirmation (package, API, Document page)
- [x] 2 The draft engine: types incl. tables, `gap()`, `format.ts`, terms, registry
- [x] 3 Scope (4.3)
- [x] **Checkpoint A:** tests pass ✓; you read scope in English and German
- [x] 4 Records for a draft, and the `drafts/:kind` loader
- [x] 5 `DraftDialog`: language, simple questions, prefills, replace warning
- [x] 6 Table questions in the dialog
- [x] 7 Draft from records beside Content
- [ ] **Checkpoint B:** end to end on the harness ✓; your review of the dialog moves to checkpoint C
- [x] 8 Organizational context (4.1)
- [x] 9 Interested parties (4.2)
- [x] 10 Legal requirements (4.2, A.5.31)
- [x] 11 Process overview (4.4)
- [x] 12 ADR 0011, design system, glossary and roadmap
- [ ] **Checkpoint C:** batch 1 done; review, commit and push

### Batch 2: clauses 5–6
- [ ] 13 Records: risks, criteria, owners, Document titles
- [ ] 14 Information security policy (5.2)
- [ ] 15 Roles and responsibilities (5.3)
- [ ] 16 Risks and opportunities (6.1.1)
- [ ] **Checkpoint D:** tests pass; policy and roles on the harness
- [ ] 17 Risk assessment methodology (6.1.2)
- [ ] 18 Risk treatment methodology (6.1.3)
- [ ] 19 Information security objectives (6.2)
- [ ] 20 ISMS change plan (6.3)
- [ ] **Checkpoint E:** batch 2 done; review, commit and push

### Batch 3: clause 7
- [ ] 21 Records: Incidents, Nonconformities, all owners, policy in force
- [ ] 22 Resource plan (7.1)
- [ ] 23 Competence records (7.2)
- [ ] **Checkpoint F:** tests pass; the competence table prefilled on the harness
- [ ] 24 Awareness records (7.3)
- [ ] 25 Communication plan (7.4)
- [ ] 26 Document control (7.5.3)
- [ ] **Checkpoint G:** batch 3 done; review, commit and push

### Batch 4: clauses 9–10
- [ ] 27 API: the Tasks list returns `doneAt`
- [ ] 28 Records: Tasks, Evidence, Supplier reviews, scans, audit findings
- [ ] 29 The reporting period (`period.ts`)
- [ ] **Checkpoint H:** all tests incl. API; review the period figures with you
- [ ] 30 Monitoring and measurement plan (9.1)
- [ ] 31 Performance report (9.1)
- [ ] 32 Internal audit programme (9.2.2)
- [ ] **Checkpoint I:** tests pass; the performance report on the harness
- [ ] 33 Internal audit report (9.2.2)
- [ ] 34 Management review (9.3)
- [ ] 35 Improvement plan (10.1)
- [ ] 36 Finish: no pending kinds, roadmap, spec implemented, ADR checked
- [ ] **Checkpoint J:** batch 4 done; review, commit and push

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A template echoes ISO or DIN wording | High | Write only from the spec's table of records and questions, never with the standard open. Remove `/tmp/iso27001.pdf` before Task 1. Review every template for close paraphrase. |
| A methodology or control description says something Isolator doesn't do | High | Templates import the facts from code (bands, treatments, roles, cadence). Tasks 17 and 26 test that a changed fixture changes the text. |
| Awkward or inconsistent German, with no separate language review | Medium | German terms come from `terms.ts` only. Write short, plain sentences. You read scope at checkpoint A, while there is only one kind. |
| The dialog inside the Edit dialog, and filling fields the form doesn't control | Medium | Tasks 5–7 are checked end to end on the harness at checkpoint B. Radix supports one dialog inside another, and fields are filled through refs, so `DocumentFields` stays a plain form. |
| The table question is awkward in a narrow dialog | Medium | Columns stack on narrow widths (Task 6), checked at tablet and mobile sizes. |
| Supplier reviews need one request per Supplier | Low | Fine for tens of Suppliers. Task 28 checks 30 on the harness. If that's too slow, ask before adding anything to the API. |
| "Where it was found" is free text, so audit findings are a guess | Low | It is only a prefill, and the Member edits the list. The spec says so. |
| A later batch's tasks turn out wrong | Low | Each batch's checkpoint re-reads the next batch's tasks before starting it. |
| The registry test breaks when the checklist changes | Low | Intended: a new checklist row needs a decision about drafts. |
| The UI can't be checked signed in, because there are no Clerk keys here | Low | Harness page plus pure-function tests. The limitation is reported with each batch. |
| `[[TODO:` already sits in a real Document | Low | Such a version can't be confirmed until the marker is removed. The 409 and the Document page both say so. |

## Decided while planning

All of these are recorded in the spec.

- **Where Draft from records sits** (2026-12-16): a button beside Content inside `DocumentFields`, on the New Document page and in the Edit dialog of a draft version.
  - Not the ⋯ menu, which is for closing, ending, reopening or deleting a record.
  - Not a header button. Both alternatives would need a second way in for the New Document page.
- **Table questions** for repeated answers, built in batch 1. Their rows are written as blocks of labelled lines.
- **Audit findings** are prefilled from Nonconformities whose "where it was found" mentions an audit.
- **Management review decisions** are not asked. They are always three gaps.

## Open questions

None.

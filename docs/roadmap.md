# Roadmap

Isolator has to carry an ISMS from nothing to a certificate and beyond. The phases set the build order, not the scope. WP Nova's own ISMS is the first full run.

## Phase 1 – Foundations

- [x] Annex A 2022 control catalog
- [x] Production image: one container for the API and web app, with Postgres outside it
- [ ] Docker Compose stack for self-hosting
- [x] File storage: on local disk, or in S3 when configured
- [x] Claiming an install, sign-in and invitations (Clerk)
- [x] Organizations and Members: creating, inviting, switching and removing
- [x] Roles: Administrator, Editor, Reviewer and Auditor
- [x] Tenancy fixes: `organization_id` on `risk_controls`, no references across Organizations
- [ ] German, English and French interface, with our own control titles
- [x] Confirmations for risks, SoA entries and Document versions
- [x] Audit trail: append-only record of every change, with CSV export
- [x] Documents

## Phase 2 – Establish

- [x] Scope as a Document
- [x] Document kinds: a catalog of 74 across clauses 4–10, supporting registers and Annex A, grouped and searchable, and Documents written in Isolator ([ADR 0010](adr/0010-document-kinds-are-a-shared-catalog.md))
- [x] Statement of Applicability: applicability, justification, status and owner per control, including own controls
- [x] Risk criteria
- [x] Asset register
- [x] Supplier register: reviews, contracts and certificates, linked assets, risks and Tasks
- [x] Asset and Supplier registers from a CSV file: download, change in a spreadsheet, preview and import
- [x] Risk register with likelihood × impact matrix, scores before and after treatment, risk owners, linked assets and controls
- [x] Risk assessments
- [x] Tasks on risks, SoA entries, Suppliers, Incidents and Nonconformities
- [x] Readiness checklist on the Overview page
- [x] Drafting a Document of a kind from the Organization's own records and a few questions, as an editable draft a Member confirms, in English or German (own wording, not ISO text; [ADR 0011](adr/0011-documents-are-drafted-from-records-and-questions.md)). All 23 kinds draft, and gaps block Confirmation

## Phase 3 – Operate

- [x] Evidence attached to SoA entries
- [x] Incident register
- [ ] In-app reminders, with optional email

## Phase 4 – Review and Certify

- [x] Nonconformity register
- [x] Internal audit and management review as Documents
- [ ] Audit file export (the page shows what goes in; the ZIP is still to come)

## Later

- [x] Server scans: OS, installed software, waiting updates, open ports and basic configuration checks on Linux servers, sent by isowatch, the Isolator agent from npm, or a shell script ([ADR 0008](adr/0008-servers-send-their-own-scans.md))
- [x] Repository scans: dependencies, their versions and open Dependabot alerts of a software asset's GitHub repository, read daily through the Isolator GitHub App ([ADR 0009](adr/0009-repositories-are-read-through-a-github-app.md))
- [ ] Scan framework: background workers, findings → risks/evidence (principles in [scans.md](scans.md))
- [ ] First integrations: Microsoft 365 / Entra ID, Google Workspace, AWS, external attack surface
- [ ] AI-drafted proposals for recurring risk assessments
- [ ] Import of an existing SoA and risk register. Imported ratings, treatments and applicability are decisions, so each needs a Confirmation before it counts

## Open questions

- Written permission from ISO/IEC, or DIN Media in Germany, for the Annex A references and titles. Until then they ship excluded from the MIT licence, see NOTICE.
- How long the Audit trail is kept, and how personal data is erased from it.
- Background jobs: pg-boss (Postgres only) vs. BullMQ (Redis).
- AI provider, data residency, and how customer data is kept out of training. Settled for drafting Documents by [ADR 0012](adr/0012-documents-can-be-drafted-in-a-chat-with-claude.md): the Claude API, with a key and an optional gateway set per install. Whoever runs the install needs a data processing agreement. Still open for AI anywhere else.

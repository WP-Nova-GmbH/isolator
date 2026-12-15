# 10. Document kinds are a shared catalog, and Documents are written in Isolator

Date: 2026-12-15
Status: accepted

## Context

Every Document has a kind that says what it is for. There were 16, and each was listed three times: in the `document_kind` enum in the API schema, in the API's request validation, and in the web app's labels and picker groups. An ISMS for ISO/IEC 27001:2022 keeps far more kinds of documented information than that: the policies and procedures behind the Annex A controls, plans, reports and registers. A generic "Policy" also stood in for the information security policy on the Readiness checklist, so any policy met clause 5.2.

A Document's content could be typed in, uploaded as a file, or both. Isolator can only work with what it can read, and drafting a Document from the Organization's own records later needs content it can edit.

## Decision

- **One catalog, in code.** The 74 Document kinds live in `packages/document-kinds`: each with a stable id, an English label, a category (clauses 4–10, supporting registers, the four Annex A themes, general) and the clauses and Annex A controls it is relevant to. A reference means relevance only. It never means a Document of the kind meets a requirement, or that a control is implemented.
- **Shared as TypeScript, without a build.** The package exports its source. Vite bundles it into the web app. The API's TypeScript compiler checks it but doesn't emit it, and Node runs it as it is, since it strips types from files outside `node_modules`. The Docker image copies its `src`.
- **The database keeps its enum.** `document_kind` stays a Postgres enum, and the schema takes its values from the catalog. A new kind needs a migration that adds the value. A renamed kind is renamed in place with `RENAME VALUE`, never by dropping and recreating the enum, which fails on rows that hold an old value. Migration 0030 renames `risk_methodology` to `risk_assessment_methodology` and `internal_audit` to `internal_audit_report`, and adds the rest.
- **Old ids stay readable.** The Audit trail is never rewritten, so its entries keep the id a kind had then. `RENAMED_DOCUMENT_KINDS` maps them to the kind they became, for labels and old links.
- **Kinds are what is available, not what is required.** The Readiness checklist still asks for the same few Documents, now by their specific kinds: the information security policy for 5.2, the risk assessment methodology for 6.1.2, the internal audit report for 9.2. A generic, password or backup policy never meets 5.2. Records Isolator keeps as registers of their own, such as the SoA, the risks and the assets, are still checked in those registers, not by whether a Document of that name exists.
- **Documents are written in Isolator.** A Document's content is text, maintained in Isolator. Text from an existing document is pasted in. A Document no longer takes an upload. A version uploaded before keeps its file, which stays readable in the version history; nothing is converted or deleted.
- **No empty Documents.** The catalog only lists kinds. An Organization creates the Documents it needs.

We rejected a table of kinds managed in the database: the kinds and their references change with the standard, not per Organization, and a typed list in code is checked by the compiler. We rejected building the package to JavaScript first, because every workspace, the dev servers and the image would then have to build it before anything else. We rejected recreating the enum from text, which would be shorter but fails on existing rows.

## Consequences

- Adding a kind takes an entry in the catalog and a migration that adds its value. A test compares the database enum with the catalog, and another migrates a database from before 0030 to check nothing is lost.
- An Organization that used a generic policy as its information security policy sees 5.2 as Missing until it changes that Document's kind. Its content and Confirmations stay as they are.
- Drafting a Document of a kind from the Organization's records can later produce editable text and a new draft version, which a Member confirms. Nothing of this is built yet.
- The package has to stay plain enough for Node's type stripping: no enums, namespaces or parameter properties, which its `erasableSyntaxOnly` setting enforces.

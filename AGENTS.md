# Agent instructions

## Commits

Conventional-commit **scope is the app the change is for**: `api` or `web`. Never a feature or domain name (`risks`, `soa`). Several apps as first-class work: `feat(api,web):`. Repo-root tooling, docs, or lockfile with no app: omit the scope (`chore:`, `docs:`).

## Domain

Use the terms in [GLOSSARY.md](GLOSSARY.md). Record decisions that are hard to reverse as ADRs in `docs/adr/`.

## ISO content

Never reproduce ISO/IEC 27001 or 27002 control text: it is copyrighted. Control references and English titles are fine, but they are excluded from the MIT licence. German and French titles, descriptions and guidance must be our own wording, not taken from national editions.

## Data

Every customer-owned table carries `organization_id` and every query on it must be scoped by it. The control catalog (`controls`) is the only global table. A query may skip the scope only to find which Organization something belongs to, and everything after it is scoped by what it found: a server's scan token ([ADR 0008](docs/adr/0008-servers-send-their-own-scans.md)), the Repository scan timer ([ADR 0009](docs/adr/0009-repositories-are-read-through-a-github-app.md)), and opening Clerk accounts at start ([ADR 0006](docs/adr/0006-sign-in-with-clerk.md)). A new exception needs an ADR.

## UI

Follow [docs/design-system.md](docs/design-system.md), including its steps for adding shadcn components; never run `shadcn init` again. Base components are in `apps/web/src/components/ui/`. Components use the semantic tokens from `apps/web/src/index.css` (`bg-surface`, `text-muted-foreground`, `bg-risk-high`); Tailwind's default palette is off. Logo artwork is in `docs/brand/`; never redraw it.

Pages show, dialogs change: a record's page is read-only, and every form opens in a dialog from a button (Edit, Add file, End Supplier). Never put open inputs on a page. See "Pages show, dialogs change" in the design system.

Tabs are routes: every tab has its own URL. A part of a page is a nested route (`/suppliers/S-03/reviews`), a filter of one list a search param (`?tab=closed`). Use `TabNav`; never keep the open tab in component state.

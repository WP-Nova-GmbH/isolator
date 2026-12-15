# 9. Repositories are read through a GitHub App

Date: 2026-11-06
Status: accepted

## Context

Software an Organization builds is an asset, and its source code lives in a repository. To manage its technical vulnerabilities (A.8.8), the Organization needs to know which packages the software depends on, in which versions, and which of them have known vulnerabilities. It should hear about a new one without someone looking it up by hand. The principles in [docs/scans.md](../scans.md) apply: read-only access, say what each check needs, a check that can't run is not a pass, credentials stay safe.

We start with GitHub, where WP Nova and most of our customers keep their code. There were three ways for Isolator to read a repository:

- A person's access token, pasted into Isolator.
- An OAuth app that acts as the person who signed in.
- A GitHub App installed on the customer's organization, which acts as itself.

We also had to decide who judges which versions are vulnerable, and when Isolator reads the repository.

## Decision

Isolator reads repositories as **the Isolator GitHub App**. WP Nova owns and registers it, and customers install it on their GitHub organization or account, choosing which repositories it may read.

- **Read-only.** The App asks for Contents, Dependabot alerts and Metadata, all read-only, and nothing else. It has no webhook. It changes nothing on GitHub.
- **The private key stays with the deployment.** The App's client ID, client secret and private key are set in the environment of the deployment that runs it, like the Clerk keys (`GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`). They are never stored in the database. With the key, Isolator makes a token for one installation when it needs one, which GitHub lets live an hour; Isolator keeps it in memory only. Without these settings the feature is off and everything else works, as ADR 0004 requires.
- **One App, one deployment.** The key can make a token for every installation of the App, so it can never ship in the image. WP Nova's own deployment holds the key for the Isolator App. Anyone else who self-hosts registers their own App with the same settings, as [docs/deployment.md](../deployment.md) describes; the code is the same.
- **An Administrator connects the installation, and Isolator checks it.** After the install, GitHub sends the person back with the installation's ID. Anyone could make up such an ID, so Isolator then has them sign in on GitHub, asks GitHub which installations of the App that person can reach, and connects the installation to their Organization only if it is among them and they administer every repository it lets Isolator read. Reaching an installation takes only read access to one of its repositories, while connecting it shows every Member of the Organization the Dependabot alerts of all of them, which GitHub shows only to repository administrators. An owner of the GitHub organization, or the person whose account it is, administers them all. Isolator then revokes the person's token: it never acts as a person. A browser-held random state ties the sign-in to the request that started it.
- **A software asset links to one repository.** An Editor links it on the asset's page, from the repositories the connected accounts let Isolator read. Isolator keeps GitHub's ID for the repository, which survives a rename. Disconnecting the account, unlinking, or retiring or deleting the asset ends the link. Connecting, disconnecting, linking and unlinking are in the Audit trail; the scans are not, because nobody changed the ISMS.
- **GitHub lists, Isolator judges.** A Repository scan reads the dependencies from GitHub's dependency graph, as an SPDX document, and the open Dependabot alerts. Our own checks, with stable IDs starting with `repo-` and Annex A references, decide what fails: an open critical or high vulnerability, a medium or low one older than 90 days, Dependabot alerts being off. When GitHub refuses, or alerts are off, the vulnerability checks couldn't run. When GitHub can't be reached, fails, or asks Isolator to slow down, that says nothing about the repository: Isolator records no scan, tries again within the hour, and the last scan's Findings stand. Three days without a scan put the asset under Needs attention.
- **A Repository scan is a Scan.** It is stored in the same `scans` table with `source = 'repository'`, and its Findings in the same `findings` table, one per asset and check. Only the latest scan of each source keeps its full facts.
- **Isolator schedules it.** A timer in the API scans each linked repository once a day, right after it is linked, and when a Member chooses Scan now. It scans one repository at a time, and a scan run twice writes the same Findings.

We rejected personal access tokens and OAuth apps because they act as a person: they see everything that person sees, break when the person leaves, and would have to be stored. We rejected matching the dependency list against an outside advisory database such as OSV.dev ourselves, because it would add a second outside service while GitHub already matches it, and an Organization that turns off Dependabot alerts sees that as a failed check. We rejected GitHub webhooks for now, because they need Isolator to be reachable from the internet, and a daily scan already meets the need. We rejected linking one asset to several repositories for now, to keep one Finding per asset and check: software made of several repositories is recorded as several assets.

## Consequences

- Isolator stores no GitHub credential. A database leak gives away which repositories are linked, not access to them.
- Customers of a deployment can only use an App whose key that deployment holds. Self-hosters register their own.
- GitHub's dependency graph and Dependabot alerts must be on for the repository. They are free, but off by default for private repositories, so the first scan often fails the Dependabot alerts check and says how to turn them on.
- Isolator learns of a new vulnerability within a day of GitHub, not at once.
- The scan timer runs in the API process until Isolator has a job queue (the roadmap's open question). Several API containers would each scan, which costs GitHub requests but writes the same Findings.
- GitHub makes the dependency list as a report that can take a while. A scan waits up to 90 seconds for it, and records the dependencies as not listed when it takes longer.
- This scan looks across Organizations outside a request, as only opening Clerk accounts at start does too ([ADR 0006](0006-sign-in-with-clerk.md)): the timer lists every link that is due, and each scan it runs is then scoped to that link's Organization. AGENTS.md lists these exceptions.

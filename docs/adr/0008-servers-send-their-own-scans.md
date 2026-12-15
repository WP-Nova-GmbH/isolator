# 8. Servers send their own scans

Date: 2026-11-05
Status: accepted

## Context

An Organization wants to know what its servers run (operating system, installed software, waiting updates, open ports) and whether they are set up well, without someone logging in to each one. This is the first Scan Isolator runs, and the first one that reaches outside the ISMS itself. [docs/scans.md](../scans.md) collects the principles: read-only access, a check that can't run is not a pass, a Finding keeps its identity from scan to scan, credentials stay safe.

There were three ways for Isolator to learn about a server:

- Isolator signs in to each server over SSH and runs read-only commands on a schedule.
- Isolator probes the server's address from outside: open ports, TLS certificates, banners.
- Software on the server reads the facts and sends them to Isolator.

## Decision

A server sends its own scans. An Editor sets up the scan on the asset's page, which makes a token for that asset. The server sends with that token, in one of two ways:

- **isowatch, the Isolator agent**, the npm package `@wp-nova/isowatch` in `packages/isowatch`, is the main way. `sudo env "PATH=$PATH" npx --yes @wp-nova/isowatch@<version> install <address>` asks for the token, which a command line would leave in sudo's log, checks it, copies the agent and its own copy of Node.js to `/opt/isowatch`, so the root service never runs a file a user can change, and starts it as a systemd service that sees the file system read-only. It checks in every minute (`POST /api/server-scan/check-in`), and Isolator answers whether a scan is due: none in the last day, none since the token was made, or a Member chose **Scan now**. The agent has no dependencies and needs Node.js 18.
- **The scan script** (`GET /api/server-scan/script`), a POSIX shell script that cron runs once a day, for servers without Node.js. It doesn't check in, so **Scan now** can't reach it.

Both collect the same way: the agent runs the same script, which the build copies into the package from the API. Both post its report to `POST /api/server-scan/reports`.

- **The script collects, the API judges.** The script sends command output as it is, in sections. The API reads it into facts (`server-scans/report.ts`) and runs our checks on them (`server-scans/checks.ts`), so a check can be added or improved without touching any server.
- **The server decides nothing.** Isolator says when to scan; the agent can't be told to run anything else. A scan only ever runs the script that came with the installed agent, never code Isolator sends.
- **A token per asset.** Isolator stores only its SHA-256 hash, shows it once, and a new token replaces the old. Stopping scans, retiring or deleting the asset removes it. Setting up, renewing and stopping are in the Audit trail; check-ins, Scan now and the scans themselves are not, because nobody changed the ISMS.
- **Findings keep their identity.** One row per asset and check holds the latest result, when its status last changed and since when it has failed. Each scan keeps the result of every check, so the history stays. Only an asset's latest scan keeps the full report, including its package list; older ones keep their summary.
- **Checks have stable IDs** and name the Annex A controls they say something about, by reference only. "Couldn't run" is its own result.
- Linux with dpkg or rpm, run as root, comes first.

We rejected SSH from Isolator because it would make Isolator hold a key to every server, need a route from Isolator into every network, and need the background job queue we haven't chosen yet. We rejected probing from outside as the only scan because it can't see the operating system or the installed software; it may come later for the external attack surface. We rejected an agent that downloads its scan from Isolator each time, because that would let anyone who controls Isolator run code as root on every server.

## Consequences

- Isolator stores no credential for a server, and needs no access to it. The server only needs to reach Isolator over HTTPS.
- Whoever installs the agent or the script has to trust it with root. The script is short and readable, only reads, and `print` shows exactly what it would send.
- The agent's check-ins show whether it is running, and let a Member ask for a scan that arrives within about a minute. Each server checks in once a minute, which is one small request per server.
- A new agent version reaches a server only when someone installs it again. A new check doesn't need one.
- A server that stops sending scans shows as overdue after three days, rather than as passing.
- A stolen token lets someone send fake scans for one asset, nothing more. Making a new token on the asset's page shuts it out.
- The check-in and report endpoints are the one place a request is matched to an Organization by something other than a signed-in Member: the token's row says which Organization and asset it is for.
- Publishing `@wp-nova/isowatch` to npm is part of releasing Isolator (`npm run publish-isowatch`). The set-up dialog names the exact version from the same commit, so a server never installs whatever happens to be latest on npm.
- Findings don't change an SoA entry, a risk or a Task by themselves yet. Linking them, muting and Evidence follow the plan in docs/scans.md.

# Deploying Isolator

This guide runs Isolator on one Linux server. One container holds the API and the web app, Caddy in front of it handles HTTPS, and Postgres runs elsewhere. Uploaded files stay on a Docker volume unless you configure S3. Sign-in runs on Clerk, the one outside service Isolator needs.

```
browser ── HTTPS ──> Caddy ──> isolator container ──> your Postgres
   │                                   │
   └────────> Clerk <──────────────────┤
                                       └── /data/storage volume, or S3
```

## What you need

- A Linux server with Docker and Docker Compose. 1 vCPU and 2 GB of RAM are plenty, because Isolator uses about 200 MB. Virus scanning needs more, see [below](#virus-scanning).
- Postgres 17 that the server can reach.
- A domain pointing at the server, with ports 80 and 443 open.
- A [Clerk](https://clerk.com) application with a production instance on a domain whose DNS you control, with sign-in by email verification code turned on. The server must reach `api.clerk.com`, and nobody can sign in while Clerk is down.
- Access to the image. WP Nova publishes it to `wp-containerz.cr.de-fra.ionos.com/isolator`, which needs a token with pull access. Without one, [build your own](#build-your-own-image).

## 1. Prepare Postgres

Create a role and a database that it owns. Isolator needs no superuser and no extensions.

```sql
CREATE ROLE isolator LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE isolator OWNER isolator;
```

Allow connections from the server's address only, and use TLS if the connection leaves a private network.

## 2. Set up the server

Log in to the registry, then create a folder for the three files below.

```sh
docker login wp-containerz.cr.de-fra.ionos.com
sudo mkdir -p /opt/isolator
cd /opt/isolator
```

**`isolator.env`** holds the settings. Create it with `install -m 600 /dev/null isolator.env`, because it contains secrets.

```sh
DATABASE_URL=postgres://isolator:choose-a-password@db.example.com:5432/isolator?sslmode=verify-full
APP_URL=https://isolator.example.com
CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLERK_JWT_KEY=-----BEGIN PUBLIC KEY-----MIIBIjANBgkqh...IDAQAB-----END PUBLIC KEY-----
```

| Setting | Meaning |
| --- | --- |
| `DATABASE_URL` | Percent-encode any special characters in the password. |
| `APP_URL` | The exact address people open, with `https://` and no trailing slash. Isolator only accepts sign-ins made there. |
| `CLERK_PUBLISHABLE_KEY` | From **API keys** in the Clerk Dashboard, for your production instance. |
| `CLERK_SECRET_KEY` | From the same page. Anyone holding it can act for your whole Clerk instance. |
| `CLERK_JWT_KEY` | Recommended. The **JWT public key** from the same page, in PEM format, on one line. With it Isolator checks sign-ins without asking Clerk. Without it, Isolator fetches Clerk's keys again after five minutes, and a slow connection to Clerk then holds up the first page someone opens after a break. The key is public, not a secret. |

In the Clerk Dashboard, ask for first and last name at sign-up. The Audit trail records people by name, and shows their email when they have none.

For `sslmode`, use one of these:

- `verify-full` encrypts the connection and checks the certificate. If your database uses a private certificate authority, see [Private database certificates](#private-database-certificates).
- `require` encrypts the connection but accepts any certificate.
- Leave `sslmode` out only on a private network you trust, because the connection is then unencrypted.

**`Caddyfile`** configures HTTPS. Caddy gets the certificate by itself. Replace `clerk.isolator.example.com` with your instance's Frontend API host, from **Domains** in the Clerk Dashboard. Clerk's sign-in loads from there, so the browser refuses it if this is wrong.

```caddyfile
isolator.example.com {
	reverse_proxy isolator:3000

	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "same-origin"
		Content-Security-Policy "default-src 'self'; script-src 'self' https://clerk.isolator.example.com https://challenges.cloudflare.com https://*.protect.clerk.com; connect-src 'self' https://clerk.isolator.example.com https://*.protect.clerk.com:*; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://img.clerk.com; frame-src blob: https://challenges.cloudflare.com https://*.protect.clerk.com; worker-src 'self' blob:"
	}
}
```

**`compose.yaml`** starts the containers. Pin a version here rather than `latest`, so a restart never changes what runs.

```yaml
services:
  isolator:
    image: wp-containerz.cr.de-fra.ionos.com/isolator:0.1.0
    restart: unless-stopped
    env_file: isolator.env
    volumes:
      - storage:/data/storage

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data

  clamav:
    image: clamav/clamav:1.4
    platform: linux/amd64
    profiles: [clamav]
    restart: unless-stopped
    volumes:
      - clamav_db:/var/lib/clamav

volumes:
  storage:
  caddy_data:
  clamav_db:
```

Port 3000 stays inside Docker, so nothing reaches Isolator except through Caddy. Run one `isolator` container at a time: the setup token and local uploads aren't shared between containers.

## 3. Start it and claim the install

```sh
docker compose up -d
docker compose logs isolator
```

Each start migrates the database and loads the control catalog before the API starts. `docker compose ps` shows `healthy` about 30 seconds later.

Until someone claims the install, the logs show a setup token, which changes on every restart. Whoever enters it becomes the Operator, so do this straight away:

1. Open your address. Isolator shows Claim.
2. Sign in, which creates your Clerk account the first time, then enter the setup token.
3. Create the first Organization, then open the invitation link it shows you.

Isolator doesn't send invitations, so you pass on the links yourself. Each link works once, for 7 days, and only for the address it was made for. A Clerk account alone opens no Organization.

## 4. Check it

- `https://isolator.example.com` opens with a valid certificate.
- `http://isolator.example.com` redirects to HTTPS.
- `curl -I http://SERVER-IP:3000` from another machine fails to connect.
- You can sign out and sign in again.
- You can upload a file on a Supplier, and download it again.

## Upgrading

Migrations only run forward, so back up first.

1. [Back up](#backups) the database and the files.
2. Change the image version in `compose.yaml`.
3. Pull the image and start it:

```sh
docker compose pull isolator
docker compose up -d isolator
docker compose logs isolator
```

The site is down for a few seconds. To go back, restore the backup and set the old version again. The old version can't run on a database that newer migrations changed.

### Viewing files in the browser

Isolator shows uploaded PDFs and images in the page, so nobody has to download Evidence to read it. The browser only allows this if the `Content-Security-Policy` in your `Caddyfile` has `blob:` in `img-src` and `frame-src`, as above. Without it, files still download, but the viewer stays empty.

### Moving to Clerk

The first version on Clerk deletes passwords and sessions from the database for good. Before upgrading:

1. Set up your Clerk application, as under [What you need](#what-you-need).
2. Add `APP_URL`, `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to `isolator.env`, and remove `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET`.
3. Change the `Content-Security-Policy` in your `Caddyfile` to the one above.

When the new version starts, it opens a Clerk account for the Operator and every Member, under the address Isolator has for them, without a password. They sign in with that address and a code Clerk emails there, and are back in their Organizations, without signing up again or a new invitation. The Operator stays the Operator. Someone who signs in with a different address starts as a new person with no Organization.

## Backups

Back up the database and the files at the same time, because records point at stored files. Isolator doesn't do this for you.

On the Postgres host:

```sh
pg_dump -Fc -U isolator isolator > isolator-$(date +%F).dump
```

In `/opt/isolator`, unless your files are in S3:

```sh
docker compose exec -T isolator tar czf - -C /data/storage . > isolator-files-$(date +%F).tar.gz
```

Also keep a copy of `isolator.env`, and store all of this away from the server. It holds your risk register and Evidence, so treat it as confidential.

To restore, stop Isolator first:

```sh
docker compose stop isolator
```

Then replace the database on the Postgres host, as a superuser:

```sh
dropdb --if-exists isolator
createdb -O isolator isolator
pg_restore -U isolator -d isolator --no-owner isolator-2026-11-02.dump
```

Then put the files back and start Isolator:

```sh
docker compose run --rm -T --no-deps --entrypoint tar isolator xzf - -C /data/storage < isolator-files-2026-11-02.tar.gz
docker compose up -d isolator
```

Accounts live in Clerk, so a restore leaves them alone and people stay signed in. Someone who joined after the backup was taken is no longer a Member, and needs a new invitation. Try a restore before you rely on it.

## Running it

| To | Do this |
| --- | --- |
| See logs | `docker compose logs -f isolator` |
| Check it's up | `GET /api/health`, which also checks the database |

People reset a forgotten password themselves on the sign-in page. To lock someone out at once, ban them in the Clerk Dashboard, and remove them as a Member of their Organization.

### S3 file storage

Add these to `isolator.env` and run `docker compose up -d isolator`:

```sh
S3_BUCKET=isolator
S3_REGION=eu-central-1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
# For an S3-compatible service:
# S3_ENDPOINT=https://fsn1.your-objectstorage.com
# S3_FORCE_PATH_STYLE=true
```

New files go to S3. Files already on the volume stay readable, so keep the volume and its backup. If you later remove `S3_BUCKET`, files in S3 show an error until you set it again.

### Virus scanning

Add these to `isolator.env`:

```sh
CLAMAV_HOST=clamav
CLAMAV_PORT=3310
```

```sh
docker compose --profile clamav up -d
```

ClamAV's documentation asks for at least 3 GiB of RAM of its own, and its image is amd64 only. Isolator refuses every upload while it can't reach the scanner, including while ClamAV loads its signatures after each start, which can take a few minutes. It also refuses infected files, and records that in the Audit trail.

### Private database certificates

If `verify-full` fails with `unable to verify the first certificate`, give Isolator your certificate authority. Put the certificate next to `compose.yaml` and add this to the `isolator` service:

```yaml
    environment:
      NODE_EXTRA_CA_CERTS: /certs/db-ca.pem
    volumes:
      - storage:/data/storage
      - ./db-ca.pem:/certs/db-ca.pem:ro
```

The host name in `DATABASE_URL` must match the database's certificate.

### Server scans

Servers send their scans to `APP_URL` themselves ([ADR 0008](adr/0008-servers-send-their-own-scans.md)), so every server you scan must reach that address over HTTPS. Isolator needs no access to the servers. If your proxy limits who can reach Isolator, let the servers reach `/api/server-scan/` too. Set it up on a server asset's page under **Server scan**.

The agent, isowatch, comes from npm (`@wp-nova/isowatch`), so a server needs to reach the npm registry once, to install it. Each agent checks in once a minute.

### Repository scans

Isolator reads a software asset's GitHub repository through a GitHub App ([ADR 0009](adr/0009-repositories-are-read-through-a-github-app.md)). WP Nova's own deployment uses the Isolator App, whose key never leaves it. To offer repository scans on your own install, register an App of your own once:

1. On GitHub, under your organization's **Settings → Developer settings → GitHub Apps**, choose **New GitHub App**.
2. Fill it in:
   - **Homepage URL**: your `APP_URL`.
   - **Callback URL**: `APP_URL/github/authorized`, such as `https://isms.example.com/github/authorized`. Leave **Request user authorization (OAuth) during installation** off.
   - **Setup URL**: `APP_URL/github/setup`, with **Redirect on update** on.
   - **Webhook**: turn **Active** off.
   - **Repository permissions**: **Contents**, **Dependabot alerts** and **Metadata**, each **Read-only**. Nothing else.
   - **Where can this GitHub App be installed?**: **Only on this account** if your Organizations' code is all in this GitHub organization, otherwise **Any account**.
3. Create it, then on its page note the **Client ID**, choose **Generate a new client secret**, and under **Private keys** choose **Generate a private key**, which downloads a `.pem` file.
4. Add these to `isolator.env` and run `docker compose up -d isolator`:

```sh
GITHUB_APP_CLIENT_ID=Iv23...
GITHUB_APP_CLIENT_SECRET=...
# The .pem file on one line: awk 'NF {printf "%s\\n", $0}' isolator.private-key.pem
GITHUB_APP_PRIVATE_KEY=-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n
```

Isolator then needs to reach `api.github.com` over HTTPS. An Administrator connects your GitHub organization under **Members and settings → GitHub**, signing in on GitHub as someone who administers every repository the App may read, such as an organization owner, and an Editor links each software asset to its repository on the asset's page. Isolator scans each linked repository once a day. Turn on **Dependabot alerts** in each repository's settings under **Code security**, or its vulnerability checks can't run.

Keep the private key as safe as `CLERK_SECRET_KEY`: it can read every repository the App is installed on. To replace it, generate a new key on the App's page, set it, restart, and delete the old key there.

### Drafting with Claude

Members can draft a Document in a chat with Claude, beside **Draft from records** ([ADR 0012](adr/0012-documents-can-be-drafted-in-a-chat-with-claude.md)). It is off until you set an API key: one from the [Claude Console](https://console.anthropic.com) under **API keys**, or your gateway's key. Add these to `isolator.env` and run `docker compose up -d isolator`:

```sh
ANTHROPIC_API_KEY=sk-ant-...
# Optional: a gateway that speaks the Claude Messages API, such as one that keeps requests in the EU.
# Its address without /v1: Isolator adds /v1/messages itself.
# ANTHROPIC_BASE_URL=https://claude-gateway.example.com
# Optional: the model, if your gateway names it differently. This is the default.
# ANTHROPIC_MODEL=claude-opus-5-5
```

With `ANTHROPIC_BASE_URL` set, every request goes to your gateway and none to Anthropic directly. The key is sent as the `x-api-key` header, so the gateway must accept it there. Isolator then needs to reach `api.anthropic.com`, or your gateway, over HTTPS. The browser never talks to Claude, so the `Content-Security-Policy` stays as it is.

**What is sent.** Only while a Member uses the chat, and only for the Document they draft:

- the Organization's name;
- the records that kind of Document needs, such as assets, Suppliers, risks or Tasks, with Members' names where the records name them;
- the kind's questions and the answers Isolator prefilled;
- the conversation.

Files, Evidence, the Audit trail and other Organizations' data are never sent. Isolator stores none of it: the conversation is gone when the dialog closes, and the logs only get the status and Anthropic's request ID of a request that failed.

**Before you set the key:**

- Members' names are personal data, and the records can hold more. You need a data processing agreement with Anthropic, or with whoever runs your gateway. Check in their terms how long they keep requests, and whether they use them for training.
- The key turns the chat on for every Organization on the install. If you host several, tell them first.
- Every reply is billed to the key's account, and Isolator doesn't show usage. Set a spend limit in the Console.

Claude's replies stream to the browser as they are written. Caddy passes them on as they come; [another proxy](#using-another-proxy) may need setting up.

## Using another proxy

Remove the `caddy` service, publish `127.0.0.1:3000:3000` on `isolator`, and point your proxy there. The proxy must:

- Serve HTTPS at the address in `APP_URL`.
- Allow request bodies of at least 26 MB. Uploads go up to 25 MB, and nginx allows only 1 MB by default.
- Add the security headers from the `Caddyfile` above. Isolator doesn't set them itself.
- For [Drafting with Claude](#drafting-with-claude), pass streamed responses on as they come, and allow a response to take up to 5 minutes. Isolator sends `X-Accel-Buffering: no`, which turns off nginx's buffering for them, but nginx's `proxy_read_timeout` of 60 s can still end a long reply: set it to `300s`.

## Publishing a new version

On a machine with the repository and Docker, logged in to the registry with push access:

```sh
cp scripts/.env.example scripts/.env   # first time only
npm run release
npm run create-docker-image -- --push
```

`npm run release` picks the version from the commits since the last `isolator-*` tag, updates `CHANGELOG.md`, then commits and tags. `fix` raises the patch version, `feat` the minor version, and "breaking change" in a commit body the major version. Other types don't start a release. Use `npm run release -- --releaseAs=patch` to choose, or `--dry-run` to preview.

The second command builds amd64 and arm64, and publishes them as that version and `latest`. Publishing doesn't change any server: [upgrade](#upgrading) each one yourself. Publishing the same version again replaces it.

### Publishing isowatch

isowatch, the agent servers send their scans with, is published to npm as `@wp-nova/isowatch` and has a version of its own. When `packages/isowatch` or the scan script changed:

1. Raise the version in `packages/isowatch/package.json`, and commit.
2. Publish it, from a machine with npm and an npm account that may publish to the `@wp-nova` organization. The script logs you in if needed, runs the agent's tests, builds it fresh and lists what goes into the package, then publishes it and tags the commit `isowatch-<version>`:

   ```sh
   npm run publish-isowatch -- --dry-run   # everything but publishing
   npm run publish-isowatch
   git push origin isowatch-<version>
   ```

3. Then build and publish the Isolator image. Its set-up dialog installs exactly the isowatch version in its commit, so publish isowatch first, or the command it shows will fail.

npm never takes the same version twice, even after unpublishing it. Servers keep the isowatch they installed until someone runs the install command again.

### Build your own image

Without registry access, build on the server from the repository and use that image in `compose.yaml`:

```sh
npm run create-docker-image
```

Leave `DOCKER_REGISTRY` unset and the image is called `isolator:<version>`. `--amd64` or `--arm64` builds for a platform other than your own.

## Troubleshooting

| What you see | What's wrong |
| --- | --- |
| Container keeps restarting, logs say `Set CLERK_SECRET_KEY and CLERK_PUBLISHABLE_KEY` or `Set APP_URL` | That setting is missing from `isolator.env`. |
| Logs say `permission denied for database` | The role doesn't own the database. See [step 1](#1-prepare-postgres). |
| Logs say `unable to verify the first certificate` | See [Private database certificates](#private-database-certificates). |
| Logs say `ERR_TLS_CERT_ALTNAME_INVALID` | The host name in `DATABASE_URL` doesn't match the database's certificate. |
| Signing in works, then every page says it didn't load | `APP_URL` doesn't match the address in the browser exactly. |
| The sign-in page shows no form | The `Content-Security-Policy` doesn't allow your Clerk host, or something else blocks Clerk. The browser console says which. |
| A PDF or image shows an empty box, but downloads fine | The `Content-Security-Policy` lacks `blob:` in `img-src` or `frame-src`. See [Viewing files in the browser](#viewing-files-in-the-browser). |
| The first page after a break takes several seconds, later ones are quick | `CLERK_JWT_KEY` isn't set, and the connection from the server to Clerk is slow. Set it. |
| Someone signs in and has no Organization | They used a different address from the one they were invited with. |
| Logs say `Couldn't open a Clerk account for user …` | Clerk refused it, and the rest of the message says why, often that sign-in by email code is off. Fix that and restart: each start tries again. |
| Every upload fails with `The virus scanner isn't reachable` | `CLAMAV_HOST` is set, but ClamAV isn't running or is still starting. |
| A file says `This file is stored in S3, but this install has no S3 settings` | `S3_BUCKET` was removed. Set it again. |
| Container keeps restarting, logs say `Set GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_PRIVATE_KEY together` | One of the three is missing. Set all of them, or none to turn repository scans off. |
| Logs say `GITHUB_APP_PRIVATE_KEY isn't a private key` | The key lost its line breaks. Write each one as `\n`, as above. |
| Connecting GitHub ends with `redirect_uri is not associated with this application` | The App's **Callback URL** isn't `APP_URL/github/authorized`. |
| The chat says `Claude refused this install’s API key` | `ANTHROPIC_API_KEY` is wrong or was revoked, or it is a gateway's key and `ANTHROPIC_BASE_URL` isn't set. |
| The chat says `Claude doesn’t know the model or address this install is set to` | `ANTHROPIC_MODEL` or `ANTHROPIC_BASE_URL` is wrong for your gateway, or `ANTHROPIC_BASE_URL` ends in `/v1`. |
| The chat says `Claude can’t be reached from this install right now` | The server can't reach `api.anthropic.com` or your gateway. |
| The chat says `Claude couldn’t take this request` | Anthropic refused it, for example because the account is out of credit. The logs show the status, and the request ID Anthropic's support asks for. |
| Claude's replies appear all at once, or the chat says `The connection to Claude ended before the reply was complete` | Your proxy buffers or times out streamed responses. See [Using another proxy](#using-another-proxy). |
| Lost the setup token | `docker compose logs isolator` shows it. Restarting prints a new one. |
| Claim doesn't appear | The install is already claimed. The Operator signs in as usual. |

See [ADR 0004](adr/0004-self-hostable-with-own-auth.md) and [ADR 0006](adr/0006-sign-in-with-clerk.md) for why it's built this way.

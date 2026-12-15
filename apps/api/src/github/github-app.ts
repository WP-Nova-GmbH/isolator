import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import type { GitHubAlert } from '../repository-scans/facts';

// Isolator reads repositories as a GitHub App with read-only access, never as a person. The App's
// private key stays in the environment, never in the database, and every token Isolator makes
// with it lives an hour at most, in memory. See docs/adr/0009-repositories-are-read-through-a-github-app.md.

type Env = Record<string, string | undefined>;

export interface GitHubAppConfig {
  clientId: string;
  clientSecret: string;
  privateKey: string;
}

/**
 * The App's settings, from GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and
 * GITHUB_APP_PRIVATE_KEY. Null while none is set: repository scans are optional (ADR 0004).
 */
export function gitHubAppConfig(env: Env): GitHubAppConfig | null {
  const values = {
    clientId: env.GITHUB_APP_CLIENT_ID?.trim(),
    clientSecret: env.GITHUB_APP_CLIENT_SECRET?.trim(),
    // An env file holds the key on one line, with its line breaks written as \n.
    privateKey: env.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, '\n').trim(),
  };
  const set = Object.values(values).filter(Boolean).length;
  if (set === 0) return null;
  if (set < 3) {
    throw new Error(
      'Set GITHUB_APP_CLIENT_ID, GITHUB_APP_CLIENT_SECRET and GITHUB_APP_PRIVATE_KEY together, or none of them.',
    );
  }
  return values as GitHubAppConfig;
}

/** GitHub refused a request, with GitHub's own reason. Status 0: GitHub couldn't be reached. */
export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  /**
   * GitHub couldn't be reached, failed, or asked Isolator to slow down: worth trying again later,
   * and no answer about the repository.
   */
  get transient() {
    return (
      this.status === 0 ||
      this.status === 429 ||
      this.status >= 500 ||
      (this.status === 403 && /rate limit/i.test(this.message))
    );
  }
}

/** fetch, with a network failure as a GitHubError, so callers handle both the same way. */
async function reach(url: string, init?: RequestInit) {
  try {
    return await fetch(url, init);
  } catch (error) {
    const reason = (error as { cause?: { message?: string } }).cause?.message ?? String(error);
    throw new GitHubError(0, `GitHub couldn’t be reached: ${reason}`);
  }
}

export interface GitHubAccount {
  login: string;
  type: string;
}

export interface GitHubInstallation {
  id: number;
  account: GitHubAccount;
}

/** An installation as the person who signed in on GitHub sees it. */
export interface ReachedInstallation extends GitHubInstallation {
  /**
   * Whether they administer every repository the installation lets Isolator read. Reaching an
   * installation takes only read access to one of its repositories, while connecting it shows an
   * Organization the Dependabot alerts of all of them, which GitHub shows only to administrators.
   */
  administersEveryRepository: boolean;
}

export interface GitHubRepository {
  id: number;
  fullName: string;
  url: string;
  defaultBranch: string;
  private: boolean;
  archived: boolean;
  pushedAt: string | null;
}

/** What Isolator asks of GitHub. Tests put a fake in its place. */
export interface GitHub {
  /** The App's slug, which its install page is named by, and its client ID. */
  app(): Promise<{ slug: string; clientId: string }>;
  /**
   * One installation of the App as the person who just signed in on GitHub sees it, or null if
   * they can't reach it. Takes the code GitHub sent back, and forgets the person's token
   * straight after.
   */
  installationOf(code: string, installationId: number): Promise<ReachedInstallation | null>;
  /** Every repository an installation lets Isolator read. */
  repositories(installationId: number): Promise<GitHubRepository[]>;
  repository(installationId: number, repositoryId: number): Promise<GitHubRepository>;
  /** The repository's dependencies, as the SPDX document GitHub's dependency graph exports. */
  sbom(installationId: number, fullName: string): Promise<unknown>;
  /** The repository's open Dependabot alerts. */
  openAlerts(installationId: number, fullName: string): Promise<GitHubAlert[]>;
}

const API = 'https://api.github.com';
const WEB = 'https://github.com';
const API_VERSION = '2022-11-28';
/** How often to ask whether a dependency list is ready, and for how long. */
const SBOM_POLL_MS = 2000;
const SBOM_WAIT_MS = 90_000;
/** At most this many pages of 100, so one huge repository can't keep a scan going for ever. */
const MAX_PAGES = 50;

interface RawRepository {
  id: number;
  full_name: string;
  html_url: string;
  default_branch: string;
  private: boolean;
  archived: boolean;
  pushed_at: string | null;
}

const toRepository = (repo: RawRepository): GitHubRepository => ({
  id: repo.id,
  fullName: repo.full_name,
  url: repo.html_url,
  defaultBranch: repo.default_branch,
  private: repo.private,
  archived: repo.archived,
  pushedAt: repo.pushed_at,
});

/** The next page's URL from a Link header. */
function nextPage(link: string | null) {
  return /<([^>]+)>;\s*rel="next"/.exec(link ?? '')?.[1] ?? null;
}

async function refusal(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    message?: string;
  } | null;
  return new GitHubError(
    response.status,
    body?.message ?? `GitHub answered ${response.status} ${response.statusText}.`,
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class GitHubApp implements GitHub {
  private readonly key: KeyObject;
  private slug: string | null = null;
  private readonly tokens = new Map<number, { token: string; expiresAt: number }>();

  constructor(private readonly config: GitHubAppConfig) {
    try {
      this.key = createPrivateKey(config.privateKey);
    } catch {
      throw new Error(
        'GITHUB_APP_PRIVATE_KEY isn’t a private key. Paste the .pem file GitHub gave you.',
      );
    }
  }

  /** A JSON Web Token that signs in as the App itself, good for nine minutes. */
  private jwt(now = Date.now()) {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    // A minute in the past, in case this clock runs ahead of GitHub's.
    const iat = Math.floor(now / 1000) - 60;
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iat,
      exp: iat + 600,
      iss: this.config.clientId,
    })}`;
    return `${unsigned}.${sign('sha256', Buffer.from(unsigned), this.key).toString('base64url')}`;
  }

  private async request(url: string, token: string, init: RequestInit = {}) {
    const response = await reach(url.startsWith('http') ? url : `${API}${url}`, {
      ...init,
      headers: {
        accept: 'application/vnd.github+json',
        'x-github-api-version': API_VERSION,
        'user-agent': 'Isolator',
        authorization: `Bearer ${token}`,
        ...init.headers,
      },
    });
    if (
      !response.ok &&
      response.status !== 202 &&
      !(response.status >= 300 && response.status < 400)
    ) {
      throw await refusal(response);
    }
    return response;
  }

  /** The items of a paged list, and whether that was all of them or MAX_PAGES cut it short. */
  private async pages<T>(path: string, token: string, items: (body: unknown) => T[]) {
    const found: T[] = [];
    let url: string | null = path;
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const response = await this.request(url, token);
      found.push(...items(await response.json()));
      url = nextPage(response.headers.get('link'));
    }
    return { found, complete: url === null };
  }

  /** Every item of a paged list. */
  private async all<T>(path: string, token: string, items: (body: unknown) => T[]) {
    return (await this.pages(path, token, items)).found;
  }

  /** A token for one installation, good for an hour. Kept until five minutes before it expires. */
  private async installationToken(installationId: number) {
    const cached = this.tokens.get(installationId);
    if (cached && cached.expiresAt - Date.now() > 5 * 60 * 1000) return cached.token;
    const response = await this.request(
      `/app/installations/${installationId}/access_tokens`,
      this.jwt(),
      { method: 'POST' },
    );
    const { token, expires_at } = (await response.json()) as {
      token: string;
      expires_at: string;
    };
    this.tokens.set(installationId, {
      token,
      expiresAt: new Date(expires_at).getTime(),
    });
    return token;
  }

  async app() {
    if (!this.slug) {
      const response = await this.request('/app', this.jwt());
      this.slug = ((await response.json()) as { slug: string }).slug;
    }
    return { slug: this.slug, clientId: this.config.clientId };
  }

  async installationOf(code: string, installationId: number) {
    const userToken = await this.userToken(code);
    try {
      const reachable = await this.all(
        '/user/installations?per_page=100',
        userToken,
        (page) => (page as { installations: GitHubInstallation[] }).installations,
      );
      const installation = reachable.find(({ id }) => id === installationId);
      if (!installation) return null;
      type Theirs = RawRepository & { permissions?: { admin?: boolean } };
      const theirs = await this.pages(
        `/user/installations/${installationId}/repositories?per_page=100`,
        userToken,
        (page) => (page as { repositories: Theirs[] }).repositories,
      );
      const readable = await this.pages(
        '/installation/repositories?per_page=100',
        await this.installationToken(installationId),
        (page) => (page as { repositories: RawRepository[] }).repositories,
      );
      const administered = new Set(
        theirs.found.filter((repo) => repo.permissions?.admin === true).map((repo) => repo.id),
      );
      return {
        id: installation.id,
        account: { login: installation.account.login, type: installation.account.type },
        // A list cut short can't show they administer every repository, so it counts as no.
        administersEveryRepository:
          theirs.complete &&
          readable.complete &&
          readable.found.every((repo) => administered.has(repo.id)),
      };
    } finally {
      await this.revoke(userToken);
    }
  }

  /** Exchanges the code GitHub sent back for the person's token. */
  private async userToken(code: string) {
    const exchange = await reach(`${WEB}/login/oauth/access_token`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code,
      }),
    });
    const body = (await exchange.json().catch(() => null)) as {
      access_token?: string;
      error_description?: string;
    } | null;
    if (!exchange.ok || !body?.access_token) {
      throw new GitHubError(
        400,
        body?.error_description ?? 'GitHub didn’t confirm who you are there. Try again.',
      );
    }
    return body.access_token;
  }

  /** Isolator never acts as the person, so their token goes as soon as it has been used. */
  private async revoke(userToken: string) {
    await fetch(`${API}/applications/${this.config.clientId}/token`, {
      method: 'DELETE',
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'Isolator',
        authorization: `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ access_token: userToken }),
    }).catch(() => null);
  }

  async repositories(installationId: number) {
    const token = await this.installationToken(installationId);
    const repos = await this.all(
      '/installation/repositories?per_page=100',
      token,
      (page) => (page as { repositories: RawRepository[] }).repositories,
    );
    return repos.map(toRepository);
  }

  async repository(installationId: number, repositoryId: number) {
    const token = await this.installationToken(installationId);
    const response = await this.request(`/repositories/${repositoryId}`, token);
    return toRepository((await response.json()) as RawRepository);
  }

  /**
   * GitHub makes the dependency list as a report: Isolator asks for one, then asks until it is
   * ready, and downloads it from where GitHub sends it.
   */
  async sbom(installationId: number, fullName: string) {
    const token = await this.installationToken(installationId);
    const started = await this.request(
      `/repos/${fullName}/dependency-graph/sbom/generate-report`,
      token,
    );
    const { sbom_url: reportUrl } = (await started.json()) as {
      sbom_url?: string;
    };
    // The token only ever goes to GitHub's API.
    if (!reportUrl || new URL(reportUrl).origin !== API) {
      throw new GitHubError(502, 'GitHub didn’t say where to fetch the dependency list.');
    }
    const deadline = Date.now() + SBOM_WAIT_MS;
    for (;;) {
      const response = await this.request(reportUrl, token, {
        redirect: 'manual',
      });
      if (response.status === 202) {
        if (Date.now() > deadline) {
          throw new GitHubError(504, 'GitHub took too long to list the dependencies.');
        }
        await wait(SBOM_POLL_MS);
        continue;
      }
      const location = response.headers.get('location');
      if (response.status >= 300 && location) {
        // A temporary download link, which needs no token.
        const download = await reach(location);
        if (!download.ok) throw await refusal(download);
        return download.json();
      }
      return response.json();
    }
  }

  async openAlerts(installationId: number, fullName: string) {
    const token = await this.installationToken(installationId);
    return this.all(
      `/repos/${fullName}/dependabot/alerts?state=open&per_page=100`,
      token,
      (page) => page as GitHubAlert[],
    );
  }
}

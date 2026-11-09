/** A GitHub account or organization that installed the Isolator app and is connected here. */
export interface GitHubInstallation {
  installationId: number;
  account: string;
  /** "Organization" or "User". */
  accountType: string;
  connectedAt: string;
  connectedByName: string;
  linkedRepositories: number;
}

export type GitHubStatus =
  | { available: false; installations: [] }
  | {
      available: true;
      /** Null while GitHub can't be reached. */
      installUrl: string | null;
      authorizeUrl: string | null;
      installations: GitHubInstallation[];
    };

/** A repository Isolator can read, to link to an asset. */
export interface GitHubRepositoryOption {
  installationId: number;
  account: string;
  repositoryId: number;
  fullName: string;
  private: boolean;
  archived: boolean;
}

const PENDING = 'isolator.github.connect';

/**
 * Remembers which installation GitHub said was made, with a random state that GitHub sends back
 * after the person signs in there. Returns the state.
 */
export function rememberConnect(installationId: string) {
  const state = crypto.randomUUID();
  sessionStorage.setItem(PENDING, JSON.stringify({ state, installationId }));
  return state;
}

/** The installation this browser started connecting, if the state matches. Forgets it. */
export function takeConnect(state: string | null) {
  const saved = sessionStorage.getItem(PENDING);
  sessionStorage.removeItem(PENDING);
  if (!saved || !state) return null;
  const pending = JSON.parse(saved) as { state: string; installationId: string };
  return pending.state === state ? pending.installationId : null;
}

/** Where GitHub sends someone back after they sign in there. Registered as the App's callback. */
export const authorizedUrl = () => `${window.location.origin}/github/authorized`;

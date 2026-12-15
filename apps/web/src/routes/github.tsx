import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, refused } from '@/lib/api';
import { authorizedUrl, rememberConnect, takeConnect, type GitHubStatus } from '@/lib/github';

type Outcome = { title: string; message: string } | null;

/**
 * GitHub sends someone here once they have installed the Isolator app, or changed which
 * repositories it may read. GitHub's word for which installation can be forged, so Isolator
 * first has them sign in on GitHub, and the API checks the installation is one they can reach,
 * and that they administer every repository it lets Isolator read.
 */
export async function githubSetupLoader({
  request,
}: LoaderFunctionArgs): Promise<Outcome | Response> {
  const params = new URL(request.url).searchParams;
  const installationId = params.get('installation_id');
  if (params.get('setup_action') === 'request') {
    return {
      title: 'Waiting for an owner on GitHub',
      message:
        'GitHub asked an owner of the organization to approve the Isolator app. Once they have, connect GitHub again.',
    };
  }
  if (!installationId) return redirect('/members');
  const status = await api<GitHubStatus>('/github');
  if (!status.available || !status.authorizeUrl) {
    return {
      title: 'GitHub can’t be reached',
      message: status.available
        ? 'Isolator couldn’t reach GitHub. Try again in a few minutes.'
        : 'GitHub isn’t set up on this install of Isolator.',
    };
  }
  const url = new URL(status.authorizeUrl);
  url.searchParams.set('redirect_uri', authorizedUrl());
  url.searchParams.set('state', rememberConnect(installationId));
  // Off to GitHub, without leaving this page in the history.
  window.location.replace(url.toString());
  return null;
}

/** GitHub sends someone here after they signed in there, to connect the installation. */
export async function githubAuthorizedLoader({
  request,
}: LoaderFunctionArgs): Promise<Outcome | Response> {
  const params = new URL(request.url).searchParams;
  const installationId = takeConnect(params.get('state'));
  if (!installationId) {
    return {
      title: 'GitHub wasn’t connected',
      message: 'This sign-in on GitHub didn’t start here. Connect GitHub again.',
    };
  }
  const result = await refused(() =>
    api('/github/installations', {
      method: 'POST',
      body: { code: params.get('code'), installationId },
    }),
  );
  if (result && 'error' in result) {
    return { title: 'GitHub wasn’t connected', message: result.error };
  }
  return redirect('/members');
}

/** Shown only when connecting stops short; otherwise these routes move straight on. */
export function GitHubConnect() {
  const outcome = useLoaderData<Outcome>();
  return (
    <>
      <PageHeader title="Connect GitHub" back={{ to: '/members', label: 'Members and settings' }} />
      {outcome ? (
        <Alert>
          <AlertTitle>{outcome.title}</AlertTitle>
          <AlertDescription>{outcome.message}</AlertDescription>
        </Alert>
      ) : (
        <p className="text-muted-foreground">Taking you to GitHub…</p>
      )}
      {outcome && (
        <Button asChild variant="outline" className="self-start">
          <Link to="/members">Back to Members and settings</Link>
        </Button>
      )}
    </>
  );
}

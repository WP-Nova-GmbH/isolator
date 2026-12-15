import { useState } from 'react';
import { useFetcher } from 'react-router';
import { FormDialog, FormDialogBody, FormDialogFooter } from '@/components/form-dialog';
import { FormError } from '@/components/form-error';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { useFormFetcher } from '@/lib/use-form-fetcher';

/** A shell command with a button that copies it. */
function Command({ label, command }: { label: string; command: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-start gap-2">
        <pre
          aria-label={label}
          className="min-w-0 flex-1 overflow-x-auto rounded-md bg-surface-sunken px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap break-all"
        >
          {command}
        </pre>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(command).then(() => setCopied(true));
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}

/** What the server runs to send its scans, with the token Isolator shows once. */
function SetupCommands({ token }: { token: string }) {
  const origin = window.location.origin;

  return (
    <div className="flex flex-col gap-4">
      <p>
        Run this on the server. It installs isowatch, Isolator’s agent, from npm as a service that
        checks in every minute, scans once a day and sends the first scan right away. It needs
        Node.js 18 or later.
      </p>
      <Command
        label="Install isowatch"
        // env keeps the user's PATH, which sudo resets: Node.js installed with nvm is found too.
        command={`sudo env "PATH=$PATH" npx --yes ${__ISOWATCH__} install ${origin}`}
      />
      <Command label="Token, to paste when it asks for it" command={token} />
      <p className="text-muted-foreground">
        Copy the token now: you won’t see it again here. isowatch asks for it rather than taking it
        on the command line, which sudo writes to its log. To see what a scan sends without sending
        it, run <code className="font-mono text-xs">isowatch print</code> on the server.
      </p>
      <details className="rounded-md border border-border px-3 py-2">
        <summary className="cursor-pointer font-medium marker:text-muted-foreground">
          No Node.js on the server? Use the script
        </summary>
        <div className="mt-3 mb-1 flex flex-col gap-4">
          <p className="text-muted-foreground">
            The same scan as a shell script that cron runs once a day. It doesn’t check in, so Scan
            now can’t reach it.
          </p>
          <Command
            label="1. Download the script, to read it before you run it"
            command={`curl -fsSLo isolator-scan.sh ${origin}/api/server-scan/script`}
          />
          <Command
            label="2. Install it, and paste the token above when it asks"
            command={`sudo sh isolator-scan.sh install ${origin}`}
          />
        </div>
      </details>
    </div>
  );
}

interface ScanSetupDialogProps {
  /** A new token replaces the server's current one. */
  renewing: boolean;
  onClose: () => void;
}

/** Makes the token a server sends its scans with, and shows how to install the agent. */
export function ScanSetupDialog({ renewing, onClose }: ScanSetupDialogProps) {
  const fetcher = useFetcher<{ token: string } | { error: string } | null>();
  const result = fetcher.data;

  return (
    <FormDialog
      title={renewing ? 'New scan token' : 'Set up server scan'}
      size="lg"
      onClose={onClose}
    >
      {result && 'token' in result ? (
        <>
          <FormDialogBody>
            <SetupCommands token={result.token} />
          </FormDialogBody>
          <DialogFooter>
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </>
      ) : (
        <fetcher.Form method="post" className="contents">
          <FormDialogBody>
            <FormError message={result && 'error' in result ? result.error : undefined} />
            {renewing ? (
              <p>
                The server’s current token stops working as soon as you make a new one. Install the
                agent again with the new token, or the server’s scans will be refused.
              </p>
            ) : (
              <>
                <p>
                  A small agent on the server sends Isolator what it runs once a day: the operating
                  system, installed packages and waiting updates, the ports it listens on, and the
                  settings of its SSH server, firewall and clock. Isolator checks them and shows
                  what isn’t well configured.
                </p>
                <p className="text-muted-foreground">
                  The agent only reads, and it reaches out to Isolator, so Isolator needs no access
                  to the server and keeps no password for it. It runs on Linux with dpkg or rpm, as
                  root.
                </p>
              </>
            )}
          </FormDialogBody>
          <FormDialogFooter>
            <Button
              type="submit"
              name="intent"
              value="scan-token"
              disabled={fetcher.state !== 'idle'}
            >
              {renewing ? 'Make new token' : 'Make token'}
            </Button>
          </FormDialogFooter>
        </fetcher.Form>
      )}
    </FormDialog>
  );
}

/** Stops the server's scans: its token stops working, and its scans so far stay on record. */
export function StopScansDialog({ onClose }: { onClose: () => void }) {
  const fetcher = useFormFetcher(onClose);

  return (
    <FormDialog title="Stop scans" onClose={onClose}>
      <fetcher.Form method="post" className="contents">
        <FormDialogBody>
          <FormError message={fetcher.data?.error} />
          <p>
            The server’s token stops working, so Isolator refuses its scans. The scans it already
            sent stay on record.
          </p>
          <p className="text-muted-foreground">
            Remove the agent from the server with{' '}
            <code className="font-mono text-xs">sudo isowatch uninstall</code>, or the script with{' '}
            <code className="font-mono text-xs">sudo isolator-scan uninstall</code>.
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button
            type="submit"
            name="intent"
            value="stop-scan"
            variant="destructive"
            disabled={fetcher.state !== 'idle'}
          >
            Stop scans
          </Button>
        </FormDialogFooter>
      </fetcher.Form>
    </FormDialog>
  );
}

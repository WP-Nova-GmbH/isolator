import { execFile } from 'node:child_process';
import { join } from 'node:path';

/** The read-only scan script the build copies from the API, next to this file. */
export const SCAN_SCRIPT = join(__dirname, 'isolator-scan.sh');

/** Runs the scan script and returns its report, without sending it. */
export function collect(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      '/bin/sh',
      [SCAN_SCRIPT, 'print'],
      { timeout: 180_000, maxBuffer: 32 * 1024 * 1024 },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });
}

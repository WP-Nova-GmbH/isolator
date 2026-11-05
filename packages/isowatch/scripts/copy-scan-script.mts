// The agent runs the same read-only scan script the API serves, so a server's facts are
// collected one way only. The API's copy is the source; the build writes it next to cli.js.
import { chmodSync, writeFileSync } from 'node:fs';
import { SERVER_SCAN_SCRIPT } from '../../../apps/api/src/server-scans/script.ts';

const target = new URL('../dist/isolator-scan.sh', import.meta.url);
writeFileSync(target, SERVER_SCAN_SCRIPT);
chmodSync(target, 0o644);
console.log('Wrote dist/isolator-scan.sh');

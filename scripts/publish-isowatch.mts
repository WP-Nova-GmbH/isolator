import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

// Publishes isowatch, the agent servers send their scans with, to npm as @wp-nova/isowatch:
//   npm run publish-isowatch                 checks, tests, builds and publishes it
//   npm run publish-isowatch -- --dry-run    does all of that but publish
//   npm run publish-isowatch -- --otp 123456 gives npm the one-time password up front
// Raise the version in packages/isowatch/package.json and commit it first. See "Publishing
// isowatch" in docs/deployment.md.

const rootDir = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const packageDir = 'packages/isowatch';

const { values: options } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    otp: { type: 'string' },
  },
});
const dryRun = options['dry-run'];

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { cwd: rootDir, stdio: 'inherit' });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed with code ${result.status}.`);
}

/** What a command prints, or null if it fails. */
function output(command: string, args: string[]) {
  const result = spawnSync(command, args, { cwd: rootDir, encoding: 'utf8', stdio: 'pipe' });
  return result.status === 0 ? result.stdout.trim() : null;
}

const { name, version } = JSON.parse(
  readFileSync(path.join(rootDir, packageDir, 'package.json'), 'utf8'),
) as { name: string; version: string };
const tag = `isowatch-${version}`;
console.log(`${dryRun ? 'Trying out' : 'Publishing'} ${name}@${version}`);

// What is published must be a commit: the build copies the scan script from the API.
const changes = output('git', [
  'status',
  '--porcelain',
  '--',
  packageDir,
  'apps/api/src/server-scans/script.ts',
]);
if (changes) {
  const message = `Commit the changes to ${packageDir} and the scan script first:\n${changes}`;
  if (dryRun) console.warn(`Warning: ${message}`);
  else fail(message);
}

// npm never takes the same version twice, even after it was unpublished.
if (output('npm', ['view', `${name}@${version}`, 'version']) === version) {
  fail(`${name}@${version} is already on npm. Raise the version in ${packageDir}/package.json.`);
}

let user = output('npm', ['whoami']);
if (!user && !dryRun) {
  console.log('Log in to npm with an account that may publish to @wp-nova.');
  run('npm', ['login']);
  user = output('npm', ['whoami']);
  if (!user) fail('npm login didn’t work.');
}
console.log(user ? `npm account: ${user}` : 'Not logged in to npm, which a dry run doesn’t need.');

run('npm', ['run', 'typecheck', '-w', packageDir]);
run('npm', ['test', '-w', packageDir]);

// Builds it fresh, then lists every file that goes into the package.
run('npm', ['pack', '--dry-run', '-w', packageDir]);

const publish = ['publish', '-w', packageDir];
if (dryRun) publish.push('--dry-run');
if (options.otp) publish.push('--otp', options.otp);
run('npm', publish);

if (dryRun) {
  console.log(`\nDry run done: ${name}@${version} would be published as listed above.`);
  process.exit(0);
}

if (output('git', ['tag', '--list', tag])) {
  console.log(`The tag ${tag} already exists, so it stays as it is.`);
} else {
  run('git', ['tag', '-a', tag, '-m', `${name} ${version}`]);
}

console.log(`
Published ${name}@${version}. A server installs it with:

  sudo env "PATH=$PATH" npx --yes ${name}@${version} install <Isolator address>

Push the tag with: git push origin ${tag}
Isolator's set-up dialog offers this version from the next image you build.`);

// dist/version.js sits one level below package.json, both in the npm package and once installed.
export const VERSION: string = (require('../package.json') as { version: string }).version;

/**
 * How to install this version. sudo resets PATH, so `env` hands it the user's own: with Node.js
 * installed for one user only, such as with nvm, `sudo npx` alone finds no npx. The token isn't
 * part of it: install asks for it, because sudo logs a command line and anyone on the server can
 * see one while it runs.
 */
export const INSTALL_COMMAND = `sudo env "PATH=$PATH" npx --yes @wp-nova/isowatch@${VERSION} install <Isolator address>`;

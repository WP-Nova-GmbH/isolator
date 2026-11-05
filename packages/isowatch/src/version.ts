// dist/version.js sits one level below package.json, both in the npm package and once installed.
export const VERSION: string = (require('../package.json') as { version: string }).version;

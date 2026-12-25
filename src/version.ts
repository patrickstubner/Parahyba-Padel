import packageJson from '../package.json';

/** Single source of truth for the shipped app version (`package.json`). */
export const APP_VERSION = packageJson.version;

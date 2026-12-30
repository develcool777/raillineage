import { fileURLToPath } from 'node:url';

/**
 * Where core's own code is, for an app's build to take its components by tag, as the app's own are, and
 * bundle the icons they name; its classes are made from it by its theme (`theme.css`). For Node only.
 */
export const SOURCE_FOLDER = fileURLToPath(new URL('../', import.meta.url));

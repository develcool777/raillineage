import { house } from './shared.js';

/**
 * A store, the one source of truth for what it holds: Pinia keeps it whole only when it is returned; and its id,
 * from its app's table (`STORE_IDS`, `src/constants/store.constants.ts`), each one store's.
 */
export const storesConfig = [
  {
    files: ['apps/*/src/**/*.store.ts'],
    plugins: { house },
    rules: { 'house/store-returns-state': 'error', 'house/store-shape': 'error' },
  },
  {
    files: ['apps/*/src/**/*.store.ts', 'apps/*/src/constants/store.constants.ts'],
    plugins: { house },
    rules: { 'house/store-ids': 'error' },
  },
];

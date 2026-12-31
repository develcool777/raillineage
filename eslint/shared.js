import { dirname } from 'node:path';
import tseslint from 'typescript-eslint';
import { ASSERTION_RULES } from '../packages/tooling/src/lint/assertionRules.utils.ts';
import { CITY_RULES } from '../packages/tooling/src/lint/cityRules.utils.ts';
import { FILE_RULES } from '../packages/tooling/src/lint/fileRules.utils.ts';
import { ID_RULES } from '../packages/tooling/src/lint/idRules.utils.ts';
import { LAYOUT_RULES } from '../packages/tooling/src/lint/layoutRules.utils.ts';
import { STORE_RULES } from '../packages/tooling/src/lint/storeRules.utils.ts';
import { WORDING_RULES } from '../packages/tooling/src/lint/wordingRules.utils.ts';

/** The repository's root, where each file's tsconfig is found from. */
export const ROOT = dirname(import.meta.dirname);

/** Loop and function shapes banned everywhere. */
export const SHARED_SYNTAX = [
  { selector: 'ForStatement[test=null]', message: 'No `for (;;)`: loop over something (`while (queue.length > 0)`, `for (const item of items)`).' },
  { selector: "WhileStatement[test.type='Literal']", message: 'No `while (true)`: put the real condition in the loop head.' },
  { selector: 'FunctionDeclaration', message: 'Use an arrow function: `const name = (…) => …`.' },
  { selector: 'FunctionExpression:not(MethodDefinition > FunctionExpression)', message: 'Use an arrow function.' },
];

/** Outside a `*.service.ts`, a class is in the wrong file. */
export const NO_CLASS_OUTSIDE_SERVICE = { selector: 'ClassDeclaration', message: 'Classes live in a `*.service.ts` file.' };

/** Each package's and app's tests, beside its code: `test/unit/` mirrors `src/`, `test/support/` is what they share. */
export const TEST_FILES = ['packages/*/test/**/*.ts', 'apps/*/test/**/*.ts'];

/**
 * The studio's Node side, `src/node/`: what runs in Node, never in a page (its commands, its dev server's plugin, the
 * services they run), but the modules it shares with its pages.
 */
export const STUDIO_NODE = 'apps/studio/src/node/**/*.ts';

/**
 * Commands run with node: `src/cli.<name>.ts`, or a feature's own, `src/…/<feature>/cli.ts`
 * (`pnpm data:boundary`, `packages/tooling/src/data/boundary/cli.ts`; `pnpm video:record`, the studio's
 * `src/node/recorder/cli.ts`), which only hands its arguments to the feature's service.
 */
export const CLI_FILES = ['packages/*/src/cli.*.ts', 'packages/*/src/**/cli.ts', 'apps/studio/src/node/**/cli.ts'];

/** Config files at a package root follow their tool's naming, not ours, and sit in no tsconfig. */
export const TOOL_CONFIGS = ['**/*.config.{js,ts,mjs}', '**/nuxt.config.ts', '**/app.config.ts', 'vitest.*.ts'];

/**
 * The house's own rules. Conventions that reuse a generic rule, each under a name of its own: a flat
 * config keeps one setting per rule per file, the last block's, so a second `no-restricted-imports`
 * would silently replace the package fences; named apart, each holds alone, and its name says which
 * convention a report is about (as in dataroom-ui). And the rules about assertions and ids, which
 * read types, about what is asked of the facts, about stores, about a test and its file named for each
 * other, about the cities, which the packages beneath the data never name, and about a measure, which `core`
 * writes (`packages/tooling/src/lint/`, tested there).
 */
export const house = {
  rules: {
    'browser-imports': tseslint.plugin.rules['no-restricted-imports'],
    'planning-imports': tseslint.plugin.rules['no-restricted-imports'],
    'pure-utils': tseslint.plugin.rules['no-restricted-imports'],
    'test-helpers': tseslint.plugin.rules['no-restricted-imports'],
    ...ASSERTION_RULES,
    ...CITY_RULES,
    ...FILE_RULES,
    ...ID_RULES,
    ...LAYOUT_RULES,
    ...STORE_RULES,
    ...WORDING_RULES,
  },
};

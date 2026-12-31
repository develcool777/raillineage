import { RuleTester } from '@typescript-eslint/rule-tester';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, test } from 'vitest';
import { storeIds, storeReturnsState, storeShape } from '../../../src/lint/storeRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/** The rule reads only the code: no types. */
const tester = new RuleTester();

/** What a store file imports, as every one does. */
const IMPORTS = `
declare const defineStore: (id: string, setup: () => object) => unknown;
declare const ref: <Value>(value: Value) => { value: Value };
declare const shallowRef: <Value>(value: Value) => { value: Value };
declare const reactive: <Value extends object>(value: Value) => Value;
declare const computed: <Value>(getter: () => Value) => { readonly value: Value };
`;

tester.run('store-returns-state', storeReturnsState, {
  valid: [
    {
      name: 'every state returned, shorthand or by another name',
      code: `${IMPORTS}
        export const useClock = defineStore('clock', () => {
          const now = ref(0);
          const map = shallowRef<object | null>(null);
          const later = computed(() => now.value + 1);
          const TICK = (next: number) => { now.value = next; };
          return { now, held: map, later, TICK };
        });`,
    },
    {
      name: 'a getter or a helper need not be returned',
      code: `${IMPORTS}
        export const useClock = defineStore('clock', () => {
          const now = ref(0);
          const doubled = computed(() => now.value * 2);
          const format = (value: number) => String(value);
          return { now, label: computed(() => format(doubled.value)) };
        });`,
    },
    {
      name: 'a ref outside a store, or in a function inside one',
      code: `${IMPORTS}
        const loose = ref(0);
        export const useClock = defineStore('clock', () => {
          const now = ref(0);
          const RESET = () => { const scratch = ref(0); now.value = scratch.value; };
          return { now, RESET };
        });`,
    },
  ],
  invalid: [
    {
      name: 'a ref, a shallow ref and a reactive left out',
      code: `${IMPORTS}
        export const useVideo = defineStore('video', () => {
          const scene = ref('loading');
          const size = ref({ width: 0, height: 0 });
          const map = shallowRef<object | null>(null);
          const seen = reactive({ title: false });
          return { scene };
        });`,
      errors: [
        { messageId: 'unreturned', data: { name: 'size' } },
        { messageId: 'unreturned', data: { name: 'map' } },
        { messageId: 'unreturned', data: { name: 'seen' } },
      ],
    },
  ],
});

/**
 * A store with this body.
 *
 * @param body - What its setup holds.
 * @returns The file.
 */
const storeOf = (body: string): string => `${IMPORTS}\nexport const useClock = defineStore('clock', () => {\n${body}\n});`;

tester.run('store-shape', storeShape, {
  valid: [
    {
      name: 'every part under its heading, in order, and returned so',
      code: storeOf(`
        const other = useOther();
        // ---- State
        const now = ref(0);
        // ---- Getters
        const later = computed(() => now.value + 1);
        // ---- Actions
        const helper = () => now.value;
        const SET_TIME = (next: number) => { now.value = next + helper(); };
        return { now, later, SET_TIME };`),
    },
    {
      name: 'a store of getters only',
      code: storeOf(`
        // ---- Getters
        const later = computed(() => 1);
        return { later };`),
    },
    {
      name: 'a helper it keeps to itself is no action',
      code: storeOf(`
        // ---- Getters
        const nameOf = (id: string) => id;
        const later = computed(() => nameOf('a'));
        return { later };`),
    },
    { name: 'not a setup store', code: `${IMPORTS}\nexport const useClock = defineStore('clock', { state: () => ({}) } as never);` },
  ],
  invalid: [
    {
      name: 'a function returned in lower case',
      code: storeOf(`
        // ---- Actions
        const setTime = () => {};
        return { setTime };`),
      errors: [{ messageId: 'action', data: { name: 'setTime' } }],
    },
    {
      name: 'headings out of order',
      code: storeOf(`
        // ---- Getters
        const later = computed(() => 1);
        // ---- State
        const now = ref(0);
        return { now, later };`),
      errors: [{ messageId: 'headings', data: { section: 'State' } }],
    },
    {
      name: 'a heading twice',
      code: storeOf(`
        // ---- State
        const now = ref(0);
        // ---- State
        const then = ref(0);
        return { now, then };`),
      errors: [{ messageId: 'headings', data: { section: 'State' } }],
    },
    {
      name: 'state without its heading',
      code: storeOf(`
        const now = ref(0);
        return { now };`),
      errors: [{ messageId: 'misplaced', data: { name: 'now', section: 'State' } }],
    },
    {
      name: 'a getter under the actions',
      code: storeOf(`
        // ---- Actions
        const later = computed(() => 1);
        return { later };`),
      errors: [{ messageId: 'misplaced', data: { name: 'later', section: 'Getters' } }],
    },
    {
      name: 'an action among the getters',
      code: storeOf(`
        // ---- Getters
        const SET_TIME = () => {};
        return { SET_TIME };`),
      errors: [{ messageId: 'misplaced', data: { name: 'SET_TIME', section: 'Actions' } }],
    },
    {
      name: 'returned out of order',
      code: storeOf(`
        // ---- State
        const now = ref(0);
        // ---- Actions
        const SET_TIME = () => {};
        return { SET_TIME, now };`),
      errors: [{ messageId: 'returned', data: { name: 'now' } }],
    },
  ],
});

/** Where the app is kept while the cases run. */
const ROOT = mkdtempSync(join(tmpdir(), 'stores-'));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

/** An app's code, where the rule finds its stores: two, one in a folder of its own and made with its id on a line of its own. */
const APP = join(ROOT, 'src');
mkdirSync(join(APP, 'constants'), { recursive: true });
mkdirSync(join(APP, 'features/clock'), { recursive: true });
writeFileSync(join(APP, 'clock.store.ts'), 'export const useClock = defineStore(STORE_IDS.CLOCK, () => ({}));');
writeFileSync(join(APP, 'features/clock/hand.store.ts'), 'export const useHand = defineStore(\n  STORE_IDS.HAND,\n  () => ({}),\n);');

/** The app's table of store ids. */
const TABLE = join(APP, 'constants/store.constants.ts');

tester.run('store-ids', storeIds, {
  valid: [
    {
      name: 'a store made with its id from the table',
      code: `${IMPORTS}export const useClock = defineStore(STORE_IDS.CLOCK, () => ({}));`,
    },
    { name: 'a call to another maker, given what it holds', code: `${IMPORTS}export const clock = ref('clock');` },
    { name: "a table whose every id is one store's", code: "export const STORE_IDS = { CLOCK: 'clock', HAND: 'hand' } as const;", filename: TABLE },
    {
      name: "a table outside an app's code, whose stores cannot be found",
      code: "export const STORE_IDS = { BELL: 'bell' };",
      filename: join(tmpdir(), 'store.constants.ts'),
    },
    { name: 'another table, which holds no store ids', code: "export const ROUTE_IDS = { BELL: 'bell', CHIME: 'bell' };", filename: TABLE },
  ],
  invalid: [
    { name: 'an id written in place', code: "defineStore('clock', () => ({}));", errors: [{ messageId: 'inPlace' }] },
    { name: 'an id written in a template', code: 'defineStore(`clock`, () => ({}));', errors: [{ messageId: 'inPlace' }] },
    {
      name: 'an id from another table, of a name of its own, or read from the table by a computed key',
      code: "defineStore(ROUTE_IDS.CLOCK, () => ({}));\ndefineStore(CLOCK_ID, () => ({}));\ndefineStore(STORE_IDS['CLOCK'], () => ({}));",
      errors: [
        { messageId: 'inPlace', line: 1 },
        { messageId: 'inPlace', line: 2 },
        { messageId: 'inPlace', line: 3 },
      ],
    },
    { name: 'no id at all', code: 'defineStore();', errors: [{ messageId: 'inPlace' }] },
    {
      name: 'two entries giving one id',
      code: "export const STORE_IDS = { CLOCK: 'clock', HAND: 'clock' } as const;",
      filename: TABLE,
      errors: [{ messageId: 'shared', data: { key: 'HAND', id: 'clock', other: 'CLOCK' } }],
    },
    {
      name: 'an entry no store is made with',
      code: "export const STORE_IDS = { CLOCK: 'clock', HAND: 'hand', BELL: 'bell' };",
      filename: TABLE,
      errors: [{ messageId: 'unused', data: { key: 'BELL' } }],
    },
    { name: 'a table not written as an object', code: 'export const STORE_IDS = idsOf(STORES);', filename: TABLE, errors: [{ messageId: 'written' }] },
    {
      name: 'a table declared with no value',
      code: 'export declare const STORE_IDS: Record<string, string>;',
      filename: TABLE,
      errors: [{ messageId: 'written' }],
    },
    {
      name: 'entries not written by name and id: spread from elsewhere, named in quotes or worked out, an id by name or a number',
      code: "export const STORE_IDS = {\n  ...SHARED_IDS,\n  'CLOCK-FACE': 'face',\n  [BELL]: 'bell',\n  CLOCK: CLOCK_ID,\n  HAND: 1,\n} as const;",
      filename: TABLE,
      errors: [2, 3, 4, 5, 6].map(line => ({ messageId: 'written' as const, line })),
    },
  ],
});

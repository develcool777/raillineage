import { RuleTester } from '@typescript-eslint/rule-tester';
import tseslint from 'typescript-eslint';
import { afterAll, describe, test } from 'vitest';
import vueParser from 'vue-eslint-parser';
import { measuresByCore } from '../../../src/lint/wordingRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/** The rule reads only what is written: no types. */
const tester = new RuleTester();

/** A component, read as ESLint reads one: its template parsed apart from its script. */
const vueTester = new RuleTester({ languageOptions: { parser: vueParser, parserOptions: { parser: tseslint.parser } } });

/**
 * A component whose template writes what it is given.
 *
 * @param template - Its template's body.
 * @returns The component's case: its code, as a `.vue` file.
 */
const component = (template: string) => ({ filename: 'file.vue', name: template, code: `<template><p>${template}</p></template>` });

tester.run('measures-by-core', measuresByCore, {
  valid: [
    { name: 'a measure core writes', code: 'const size = formatKm(line.km);' },
    { name: 'a word that starts as a unit does', code: `const said = \`\${count} more\`;` },
    { name: 'a unit before any value', code: `const said = \`km \${count}\`;` },
    { name: 'a share for a style, which is no wording', code: `const width = \`\${share * 100}%\`;` },
  ],
  invalid: [
    {
      name: 'a length written after its value',
      code: `const size = \`\${Math.round(km)} km\`;`,
      errors: [{ messageId: 'written', data: { unit: 'km' } }],
    },
    {
      name: 'a time, an area and a walk, each after its value',
      code: `const said = \`\${minutes} min · \${area} km² · \${metres} m\`;`,
      errors: [
        { messageId: 'written', data: { unit: 'min' } },
        { messageId: 'written', data: { unit: 'km²' } },
        { messageId: 'written', data: { unit: 'm' } },
      ],
    },
  ],
});

vueTester.run('measures-by-core, in a template', measuresByCore, {
  valid: [component('{{ formatMinutes(route.minutes) }}'), component('<ReelNumber :count="km" /> km'), component('{{ name }} stops')],
  invalid: [
    {
      ...component('{{ Math.round(route.minutes) }} min'),
      errors: [{ messageId: 'written', data: { unit: 'min' }, line: 1, column: 43, endLine: 1, endColumn: 45 }],
    },
    { ...component(`<span :title="\`\${km} km\`" />`), errors: [{ messageId: 'written', data: { unit: 'km' } }] },
  ],
});

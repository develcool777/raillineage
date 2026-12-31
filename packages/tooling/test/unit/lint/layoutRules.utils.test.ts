import { RuleTester } from '@typescript-eslint/rule-tester';
import tseslint from 'typescript-eslint';
import { afterAll, describe, test } from 'vitest';
import vueParser from 'vue-eslint-parser';
import { frameUnits } from '../../../src/lint/layoutRules.utils';

// The rule tester runs its cases as Vitest's tests.
RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = test;

/** The rule reads only what is written: no types. */
const tester = new RuleTester();

/** A component, read as ESLint reads one: its template parsed apart from its script. */
const vueTester = new RuleTester({ languageOptions: { parser: vueParser, parserOptions: { parser: tseslint.parser } } });

/**
 * A component whose template is the one given.
 *
 * @param template - Its template's body.
 * @returns The component's case: its code, as a `.vue` file.
 */
const component = (template: string) => ({ filename: 'file.vue', name: template, code: `<template>${template}</template>` });

tester.run('frame-units', frameUnits, {
  valid: [
    { name: "a size in the frame's units", code: "const top = '4cqmin';" },
    { name: "a value in the frame's units", code: `const width = \`\${share}cqw\`;` },
    { name: 'a word that starts as a unit does', code: `const said = \`\${count} views\`;` },
    { name: 'a word right after a value that starts as a unit does', code: `const tag = \`\${kind}view\`;` },
    { name: "a unit's name in a template, with no value before it", code: 'const name = `vh`;' },
    { name: 'a unit with no number', code: "const name = 'vw';" },
    { name: 'a share for a style', code: `const width = \`\${share * 100}%\`;` },
  ],
  invalid: [
    { name: "a number in the window's units", code: "const top = '4vmin';", errors: [{ messageId: 'window', data: { size: '4vmin' } }] },
    { name: "a value in the window's units", code: `const width = \`\${share}vw\`;`, errors: [{ messageId: 'window', data: { size: 'vw' } }] },
    {
      name: "the window's small, large and dynamic units, and a Tailwind class that is one",
      code: "const sizes = ['100dvh', '50svw', 'h-screen min-h-dvh'];",
      errors: [
        { messageId: 'window', data: { size: '100dvh' } },
        { messageId: 'window', data: { size: '50svw' } },
        { messageId: 'window', data: { size: 'h-screen' } },
        { messageId: 'window', data: { size: 'min-h-dvh' } },
      ],
    },
  ],
});

vueTester.run('frame-units, in a template', frameUnits, {
  valid: [
    component('<p class="top-[4cqmin] text-[2cqmin]" />'),
    component(`<p :style="{ width: \`\${share}cqw\` }" />`),
    component('<p>4vmin</p>'),
    component('<p title="vw is the window\'s width" />'),
  ],
  invalid: [
    {
      ...component('<p class="top-[4vmin] h-dvh" />'),
      errors: [
        { messageId: 'window', data: { size: '4vmin' } },
        { messageId: 'window', data: { size: 'h-dvh' } },
      ],
    },
    { ...component(`<p :style="{ width: \`\${share}vw\` }" />`), errors: [{ messageId: 'window', data: { size: 'vw' } }] },
    { ...component(`<p :class="'max-w-[70vw]'" />`), errors: [{ messageId: 'window', data: { size: '70vw' } }] },
  ],
});

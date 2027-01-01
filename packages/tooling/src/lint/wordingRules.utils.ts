import type { TSESTree } from '@typescript-eslint/utils';
import { createRule, withTemplate } from './rule.utils.ts';

/** A unit a measure is written in, just after its value: a length or an area of track, a walk, a time. */
const UNIT = String.raw`\s*(km²|km|min|m|h)(?![\p{L}\p{N}])`;

/** A template literal's text after a value, starting with a unit: `${km} km`. */
const AFTER_VALUE = new RegExp(`^${UNIT}`, 'u');

/** A unit just after a value a component's template writes: `{{ minutes }} min`. */
const AFTER_MUSTACHE = new RegExp(String.raw`\}\}${UNIT}`, 'gu');

/**
 * What the apps write of a measure is `core`'s, written once the same everywhere: a length of track, an area,
 * a walk, a time in minutes (`formatKm`, `formatArea`, `formatWalk`, `formatMinutes`), never a value with its
 * unit written after it where it is shown. A number that rolls is a component, its unit after it.
 */
export const measuresByCore = createRule({
  name: 'measures-by-core',
  meta: {
    type: 'problem',
    docs: { description: "A length, an area, a walk or a time is written by core's wording." },
    messages: {
      written:
        '`{{unit}}` written after a value: `core` writes a measure, the same everywhere: `formatKm`, `formatArea`, `formatWalk` (`@raillineage/core/sizes.utils`), `formatMinutes` (`durations.utils`).',
    },
    schema: [],
    defaultOptions: [],
  },
  create: context => {
    const { sourceCode } = context;
    /**
     * Reports a template literal's text after a value that starts with a unit.
     *
     * @param node - The text.
     */
    const TemplateElement = (node: TSESTree.TemplateElement): void => {
      const unit = node.parent.quasis[0] === node ? undefined : AFTER_VALUE.exec(node.value.raw)?.[1];
      if (unit !== undefined) context.report({ node, messageId: 'written', data: { unit } });
    };
    return withTemplate(
      context,
      { TemplateElement },
      {
        TemplateElement,
        // A component's template, read as it is written: a unit after a value it writes, `{{ … }}`.
        Program: () => {
          for (const { index, 1: unit = '' } of sourceCode.text.matchAll(AFTER_MUSTACHE))
            context.report({
              loc: { start: sourceCode.getLocFromIndex(index), end: sourceCode.getLocFromIndex(index + 2) },
              messageId: 'written',
              data: { unit },
            });
        },
      },
    );
  },
});

/** The rules about the wording, by name: what the house plugin (`eslint/shared.js`) adds to its own. */
export const WORDING_RULES = { 'measures-by-core': measuresByCore };

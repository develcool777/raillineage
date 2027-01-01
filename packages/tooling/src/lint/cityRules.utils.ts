import { createRule } from './rule.utils.ts';

/** What the rule is told: the names a city goes by, every city kept, by its id and the name its network gives it. */
type Options = [{ names: string[] }];

/**
 * The packages beneath the data know no city: they draw, play, word and answer for any network, so a city's id
 * or name written in one, in its code, a comment or a test, is a rule for one city or a test that holds
 * for it alone. A city's own facts are the engine's city tests, the one place one is named.
 */
export const unnamedCities = createRule<Options, 'named'>({
  name: 'unnamed-cities',
  meta: {
    type: 'problem',
    docs: { description: 'The packages beneath the data name no city.' },
    messages: {
      named:
        "`{{name}}` is a city's: a package beneath the data draws, plays, words and answers for any network. A city's own facts are the engine's city tests (`packages/engine/test/cities/`).",
    },
    schema: [
      {
        type: 'object',
        properties: { names: { type: 'array', items: { type: 'string' } } },
        required: ['names'],
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ names: [] }],
  },
  create: (context, [{ names }]) => {
    // Each name whole, in any case: `Kyiv` in a comment, `kyiv` in a string, not the `kyivan` of another word.
    const named = new RegExp(String.raw`\b(?:${names.map(name => RegExp.escape(name)).join('|')})\b`, 'gi');
    return {
      Program: () => {
        if (names.length === 0) return;
        for (const [index, line] of context.sourceCode.lines.entries())
          for (const { index: column, 0: name } of line.matchAll(named))
            context.report({
              loc: { start: { line: index + 1, column }, end: { line: index + 1, column: column + name.length } },
              messageId: 'named',
              data: { name },
            });
      },
    };
  },
});

/** The rules about the cities: the packages beneath the data name none. */
export const CITY_RULES = { 'unnamed-cities': unnamedCities };

import type { TSESTree } from '@typescript-eslint/utils';
import { createRule, withTemplate } from './rule.utils.ts';

/** A unit of the window's: `vw`, `vh`, `vmin`, `vmax`, `vi`, `vb`, and the small, large and dynamic ones (`dvh`, `svw`…). */
const WINDOW_UNIT = '[sld]?v(?:w|h|i|b|min|max)';

/** A size of the window's written out: a number in a window's unit (`4vmin`), or a Tailwind class that is one (`h-dvh`, `w-screen`). */
const WINDOW_SIZE = new RegExp(
  String.raw`(?<![\p{L}\p{N}_-])(?:\d*\.?\d+${WINDOW_UNIT}|(?:min-|max-)?(?:h|w|size)-(?:screen|[sld]v[wh]))(?![\p{L}\p{N}_-])`,
  'gu',
);

/** A template literal's text after a value, starting with a window's unit: `${width}vw`. */
const AFTER_VALUE = new RegExp(String.raw`^${WINDOW_UNIT}(?![\p{L}\p{N}_-])`, 'u');

/**
 * What a video shows is laid out in its frame, its own size, wherever the frame is shown: the window, as it
 * is recorded, or a box on the studio's setup page at the size it records at. So its sizes are the frame's
 * (`cqw`, `cqh`, `cqmin`), never the window's (`vw`, `vmin`, `h-dvh`), and so are those of `core`'s
 * components, which both apps show in theirs.
 */
export const frameUnits = createRule({
  name: 'frame-units',
  meta: {
    type: 'problem',
    docs: { description: "A size in a video's frame is the frame's, never the window's." },
    messages: {
      window:
        "`{{size}}` is the window's: a video's frame is laid out in its own size, wherever it is shown, so a size in it is the frame's, `cqw`, `cqh` or `cqmin` (hundredths of its width, height or shorter side).",
    },
    schema: [],
    defaultOptions: [],
  },
  create: context => {
    /**
     * Reports each size of the window's in a text, and one whose unit follows a value it is put after.
     *
     * @param node - Where the text is.
     * @param text - The text as written.
     * @param afterValue - Whether it follows a value: a template literal's text after an expression.
     */
    const check = (node: TSESTree.Node, text: string, afterValue: boolean): void => {
      const sizes = [...text.matchAll(WINDOW_SIZE)].map(([size]) => size);
      const unit = afterValue ? AFTER_VALUE.exec(text)?.[0] : undefined;
      for (const size of unit === undefined ? sizes : [unit, ...sizes]) context.report({ node, messageId: 'window', data: { size } });
    };
    const Literal = (node: TSESTree.Literal): void => {
      if (typeof node.value === 'string') check(node, node.value, false);
    };
    const TemplateElement = (node: TSESTree.TemplateElement): void => {
      check(node, node.value.raw, node.parent.quasis[0] !== node);
    };
    return withTemplate(
      context,
      {
        Literal,
        TemplateElement,
        // A static attribute's value, a component's `class` among them.
        VLiteral: (node: TSESTree.Node & { value: string }) => {
          check(node, node.value, false);
        },
      },
      { Literal, TemplateElement },
    );
  },
});

/** The rules about how things are laid out, by name: what the house plugin (`eslint/shared.js`) adds to its own. */
export const LAYOUT_RULES = { 'frame-units': frameUnits };

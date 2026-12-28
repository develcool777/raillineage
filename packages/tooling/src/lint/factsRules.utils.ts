import { AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';
import type { TSESTree } from '@typescript-eslint/utils';
import type { Type } from 'typescript';
import { createRule } from './rule.utils.ts';

/** What the engine's index says of where things are, by its members, and the facts' answer to ask instead. */
const GEOMETRY = new Map([
  ['coordOf', '`facts.coordinateOf(station)`'],
  ['stationOf', '`facts.coordinateOf(station)`, and its names `facts.namesAt`'],
  ['segments', '`facts.trackOf(segment)`'],
  ['extent', '`facts.extent`'],
  ['extentOf', "`facts.extent`, or today's track's, a sketch's (`facts.sketch().extent`)"],
  ['centre', '`facts.extent`'],
]);

/**
 * Whether a type is the engine's index, or may be.
 *
 * @param type - The type.
 * @returns True for one.
 */
const isIndex = (type: Type): boolean => (type.isUnion() ? type.types.some(isIndex) : type.getSymbol()?.getName() === 'NetworkIndex');

/**
 * Where a station is, where a segment's track runs and what frames the network are the facts' answers,
 * by the ids every other answer names them by (`NetworkGeometry`: `coordinateOf`, `trackOf`, `extent`),
 * never read off the engine's index, its inside.
 */
export const factsGeometry = createRule({
  name: 'facts-geometry',
  meta: {
    type: 'problem',
    docs: { description: "Where things are is asked of the facts, by id, never read off the engine's index." },
    schema: [],
    messages: {
      index: "Where things are is the facts' answer, by id (`NetworkGeometry`): {{ answer }}, not the engine's index (`{{ name }}`).",
    },
    defaultOptions: [],
  },
  create: context => {
    const services = ESLintUtils.getParserServices(context);
    /**
     * Reports a member of the index that says where things are.
     *
     * @param node - Where it is named.
     * @param name - The member's name.
     * @param holder - What it is read of: an object, or what is destructured.
     */
    const check = (node: TSESTree.Node, name: string, holder: TSESTree.Node): void => {
      const answer = GEOMETRY.get(name);
      if (answer !== undefined && isIndex(services.getTypeAtLocation(holder))) context.report({ node, messageId: 'index', data: { name, answer } });
    };
    return {
      MemberExpression: node => {
        if (!node.computed && node.property.type === AST_NODE_TYPES.Identifier) check(node.property, node.property.name, node.object);
      },
      ObjectPattern: node => {
        for (const property of node.properties)
          if (property.type === AST_NODE_TYPES.Property && !property.computed && property.key.type === AST_NODE_TYPES.Identifier)
            check(property.key, property.key.name, node);
      },
    };
  },
});

/** The rules about what is asked of the facts, by name: what the house plugin (`eslint/shared.js`) adds to its own. */
export const FACTS_RULES = { 'facts-geometry': factsGeometry };

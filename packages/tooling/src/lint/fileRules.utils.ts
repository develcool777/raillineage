import { AST_NODE_TYPES } from '@typescript-eslint/utils';
import type { TSESTree } from '@typescript-eslint/utils';
import { existsSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { createRule, withTemplate } from './rule.utils.ts';

/** Where a package's tests sit, beside its code: `test/unit/` mirrors `src/`. */
const TESTS = '/test/unit/';

/** Where a package's code sits. */
const SOURCES = '/src/';

/** What a test is called after the name of the file it tests: run in node, or in happy-dom. */
const TEST_ENDINGS = ['.test.ts', '.spec.ts'];

/** What a source file a test is named for may be: code, or a component. */
const SOURCE_ENDINGS = ['.ts', '.vue'];

/**
 * A file's place in its package: the package's folder, and the file's path past the folder named.
 *
 * @param filename - The file, its whole path.
 * @param folder - The folder its package keeps it in.
 * @returns The package's folder and the rest; `null` for a file not in such a folder.
 */
const placeIn = (filename: string, folder: string): { root: string; path: string } | null => {
  const whole = filename.replaceAll('\\', '/');
  const start = whole.lastIndexOf(folder);
  if (start === -1) return null;
  return { root: whole.slice(0, start), path: whole.slice(start + folder.length) };
};

/**
 * A file's name without how it ends.
 *
 * @param path - The file.
 * @param endings - What it may end with.
 * @returns The rest.
 */
const withoutEnding = (path: string, endings: readonly string[]): string => {
  const ending = endings.find(each => path.endsWith(each));
  return ending ? path.slice(0, -ending.length) : path;
};

/**
 * The file a test is named for: `test/unit/<path>.<role>.test.ts` tests `src/<path>.<role>.ts`, its
 * name whole, suffix and all (`trains.service.test.ts` tests `trains.service.ts`, and
 * `trains.utils.test.ts` its utils), as dataroom-ui's tests are named.
 *
 * @param path - The test, past `test/unit/`.
 * @returns The source files it may be named for, from the package's folder.
 */
const sourcesFor = (path: string): string[] => SOURCE_ENDINGS.map(ending => `${SOURCES.slice(1)}${withoutEnding(path, TEST_ENDINGS)}${ending}`);

/**
 * The tests a source file may have: `src/<path>.ts` is tested in `test/unit/<path>.test.ts`, or in
 * `.spec.ts` where it makes elements of its own.
 *
 * @param path - The source file, past `src/`.
 * @returns The tests it may have, from the package's folder.
 */
const testsFor = (path: string): string[] => TEST_ENDINGS.map(ending => `${TESTS.slice(1)}${withoutEnding(path, SOURCE_ENDINGS)}${ending}`);

/**
 * A test and the file it tests are named for each other, so each is found from the other: a test in
 * `test/unit/` is named for a source file that is there, and a source file this rule is turned on for
 * (each service, utils and store) has its test. A rename or a delete that leaves either behind is caught.
 */
export const mirroredTests = createRule({
  name: 'mirrored-tests',
  meta: {
    type: 'problem',
    docs: { description: 'A test is named for the source file it tests, and a source file has its test.' },
    messages: {
      noSource: 'A test is named for the file it tests, suffix and all: there is no {{source}}.',
      noTest: 'Each service, utils and store file has its test, named for it: there is no {{test}}.',
    },
    schema: [],
    defaultOptions: [],
  },
  create: context => ({
    Program: node => {
      const test = placeIn(context.filename, TESTS);
      if (test) {
        const sources = sourcesFor(test.path);
        if (sources.every(source => !existsSync(`${test.root}/${source}`)))
          context.report({ node, messageId: 'noSource', data: { source: sources.join(' or ') } });
        return;
      }
      const source = placeIn(context.filename, SOURCES);
      if (!source) return;
      const tests = testsFor(source.path);
      if (tests.every(each => !existsSync(`${source.root}/${each}`))) context.report({ node, messageId: 'noTest', data: { test: tests.join(' or ') } });
    },
  }),
});

/**
 * What names one of a city's files or the folder they are kept in: a city file's ending, the list of
 * cities, the pronunciations its videos share, the data's folders, the cities' and the videos'.
 */
const DATA_FILE =
  /\.(?:boundary|story)\.json|\.(?:dark|light)\.webp|\.social\.jpg|\bcities\.json|\bpronunciations\.json|^(?:\.{1,2}\/)*cities\/$|\bdata\/(?:cities|videos)\b/;

/**
 * A city's files, and its videos', are named by the parser alone, which knows where each is kept and is the one
 * to read and write it: a name or a path of one written anywhere else is a second door, and a second idea of
 * where the data is.
 */
export const dataFiles = createRule({
  name: 'data-files',
  meta: {
    type: 'problem',
    docs: { description: "A city's files, and its videos', are named and found by the parser alone." },
    messages: {
      named:
        "A city's files, and its videos', are found by the parser: `storedCity`, `readCity`, `readVideos`, `writePicture` (`@raillineage/parser/stored.utils`) in Node, `servedAddressOf`, `fetchCity`, `fetchVideos` (`@raillineage/parser/served.utils`) in the browser.",
    },
    schema: [],
    defaultOptions: [],
  },
  create: context => {
    /**
     * Reports a text that names a city's file.
     *
     * @param node - Where it is written.
     * @param text - What it says.
     */
    const check = (node: TSESTree.Node, text: string): void => {
      if (DATA_FILE.test(text)) context.report({ node, messageId: 'named' });
    };
    const visitors = {
      Literal: (node: TSESTree.Literal) => {
        if (typeof node.value === 'string') check(node, node.value);
      },
      TemplateElement: (node: TSESTree.TemplateElement) => check(node, node.value.raw),
    };
    return withTemplate(context, visitors, visitors);
  },
});

/** A path written from the file's own folder: `./…` or `../…`. */
const RELATIVE = /^\.{1,2}(?:\/|$)/;

/**
 * Whether a path is a folder or in it.
 *
 * @param path - The path, whole.
 * @param folder - The folder, whole.
 * @returns True if it is.
 */
const isWithin = (path: string, folder: string): boolean => {
  const rest = relative(folder, path);
  return rest === '' || (!rest.startsWith('..') && !isAbsolute(rest));
};

/** What the rule is told: the repository's root, and each package's folder from it. */
type PackageOptions = [{ root: string; packages: string[] }];

/**
 * Another package is reached through its door, its exports (`@raillineage/<package>/…`), never by a path into
 * its folder, which would take what it keeps to itself: a path is judged by the folder it leads to, each
 * package known by its own. What is in none of them is no package's: `data/`, which the parser alone reads
 * (`house/data-files`), and the root's shared settings, which a tool's config takes by their path.
 */
export const packageDoors = createRule<PackageOptions, 'byPath'>({
  name: 'package-doors',
  meta: {
    type: 'problem',
    docs: { description: 'Another package is imported by its exports, never by a path into its folder.' },
    messages: {
      byPath:
        "`{{folder}}` is another package: import it by its exports (`@raillineage/<package>/…`, its tests' helpers from `@raillineage/<package>/testing/…`), never by a path into its folder.",
    },
    schema: [
      {
        type: 'object',
        properties: { root: { type: 'string' }, packages: { type: 'array', items: { type: 'string' } } },
        required: ['root', 'packages'],
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ root: '', packages: [] }],
  },
  create: (context, [{ root, packages }]) => {
    const folders = packages.map(folder => resolve(root, folder));
    const own = folders.find(folder => isWithin(context.filename, folder));
    /**
     * Reports a path that leads into another package's folder.
     *
     * @param node - Where it is written.
     * @param path - What it says: a path, or anything else an import's source can be.
     */
    const check = (node: TSESTree.Node, path: unknown): void => {
      if (typeof path !== 'string' || !RELATIVE.test(path)) return;
      const target = resolve(dirname(context.filename), path);
      const other = folders.find(folder => folder !== own && isWithin(target, folder));
      if (other) context.report({ node, messageId: 'byPath', data: { folder: relative(root, other) } });
    };
    return {
      ImportDeclaration: node => check(node.source, node.source.value),
      ImportExpression: node => check(node.source, node.source.type === AST_NODE_TYPES.Literal ? node.source.value : null),
      ExportAllDeclaration: node => check(node.source, node.source.value),
      ExportNamedDeclaration: node => check(node.source ?? node, node.source?.value),
    };
  },
});

/**
 * The rules about files: a test and its source named for each other; a city's files named by the parser alone;
 * another package reached by its exports, never by a path into its folder.
 */
export const FILE_RULES = { 'mirrored-tests': mirroredTests, 'data-files': dataFiles, 'package-doors': packageDoors };

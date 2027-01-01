# @raillineage/tooling

The repo's own tools: the house's lint rules, which read types, `pnpm test-mutation`, and the commands
that keep the data (`pnpm data:boundary`, `data:previews`). Nothing here ships; nothing in `src/` of
another package imports it.

## The house's lint rules (`src/lint/`)

The conventions in `../../docs/CONVENTIONS.md` that no plugin's rule can check, each a typed rule
(`@typescript-eslint/utils`), tested with its own cases in `test/unit/lint/`. `eslint/shared.js` gathers
them under the `house` plugin, and each `eslint/*.config.js` turns on its own:

| rule                        | file                      | holds                                                                    |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------ |
| `house/bounded-assertion`   | `assertionRules.utils.ts` | a `!` only on an index a loop's head bounds, with its comment            |
| `house/checked-ids`         | `idRules.utils.ts`        | a string made an id only where it is checked                             |
| `house/branded-spread-key`  | `idRules.utils.ts`        | no id key beside a spread, which TypeScript checks nothing under         |
| `house/branded-record-keys` | `idRules.utils.ts`        | a record keyed by ids walked with `keysOf`/`entriesOf`                   |
| `house/served-files`        | `idRules.utils.ts`        | a city's file typed only at its door (`@raillineage/parser`)             |
| `house/store-returns-state` | `storeRules.utils.ts`     | a setup store returns all its state                                      |
| `house/store-shape`         | `storeRules.utils.ts`     | a store's headings, their order, its actions' capitals                   |
| `house/mirrored-tests`      | `fileRules.utils.ts`      | a test and its source file named for each other, both ways               |
| `house/data-files`          | `fileRules.utils.ts`      | a city's files named and found by the parser alone                       |
| `house/package-doors`       | `fileRules.utils.ts`      | another package imported by its exports, never by a path into its folder |
| `house/unnamed-cities`      | `cityRules.utils.ts`      | no city named beneath the data, but in the engine's city tests           |
| `house/measures-by-core`    | `wordingRules.utils.ts`   | no unit written after a value in the app: a measure is `core`'s to write |

Four more, `house/browser-imports`, `house/planning-imports`, `house/pure-utils` and `house/test-helpers`, are `no-restricted-imports`
under a name of their own (`eslint/shared.js`). A rule's link in a report points at its convention in
docs/CONVENTIONS.md (`rule.utils.ts`).

## Mutation testing (`src/cli.mutation.ts`, `src/mutation/`)

`pnpm test-mutation <folder>…` runs Stryker over the folders named, against their tests (a `src/`
folder's mirror in `test/unit/`), and adds the score to `test-reports/mutation-scores.json`, which is
committed. With no folder, it lists those it can run with their last scores. Its options and the
report's place are at the top of `cli.mutation.ts`.

## The data's commands (`src/data/`)

Each keeps some of the files in the repository's `data/` ([data/README.md](../../data/README.md) says what
each file is): a folder, `src/data/<feature>/`, its `cli.ts` handing its arguments to the feature and
saying what it reports, a function in its utils (or a service where it holds state: the previews'
Chrome), and one types and one constants file. Only the parser knows where a file is kept and reads or
writes it (`@raillineage/parser/stored.utils`): a command asks it for the cities and their files, checked,
and writes what it makes through it, checked too, so nothing it writes is refused when it is read.

```text
src/data/city.utils.ts   the cities a command is asked for: one, or every city kept
src/data/boundary/       pnpm data:boundary [city [relation]]   fetchBoundaries    each outline, from OpenStreetMap
src/data/preview/        pnpm data:previews [city]              PreviewRenderer    each city's pictures, in Chrome
test/unit/data/          mirrors src/data/, and checks every city's files
```

## Traps

- **It runs as Node runs TypeScript**: types stripped, nothing compiled. Erasable syntax only, and a
  runtime import names its file, `.ts` included. ESLint loads the rules the same way.
- **The Stryker patch** (`patches/@stryker-mutator__core@10.1.1.patch`) switches static mutants on before
  any test imports their module (stryker-js#6144). Drop it once a release has the fix.

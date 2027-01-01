import betterTailwindcss from 'eslint-plugin-better-tailwindcss';

/**
 * A Tailwind class written as its token, as in dataroom-ui: an arbitrary value that has one is the token
 * (`w-[100px]` → `w-25`, at the browser's 16px root), and a pair that one utility says is that one
 * (`w-4 h-4` → `size-4`, `px-4 py-4` → `p-4`). Read against the app's theme from its CSS entry, Nuxt UI's
 * included, so a token it defines counts; in a template, a `class`/`:class`, and in a script, a `cn()`.
 *
 * Not `collapse`, the canonical rule's merging of different properties: it would write `text-sm
 * leading-relaxed` as `text-sm/relaxed`, which sets the line height without the `--tw-leading` that
 * `leading-relaxed` sets, and a child with a `text-*` of its own inherits that.
 */
const RULES = {
  'better-tailwindcss/enforce-canonical-classes': ['error', { collapse: false }],
  'better-tailwindcss/enforce-shorthand-classes': 'error',
};

export const tailwindConfig = [
  // Each against its own theme, from its CSS entry, found from its folder, against the root ESLint runs at:
  // the site's, the studio's, and core's components' (the theme both apps share). Not found, the plugin
  // turns its rules off with only a warning, so each is looked for where it is.
  {
    files: ['apps/site/src/**/*.{ts,vue}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: { 'better-tailwindcss': { cwd: 'apps/site', entryPoint: 'src/css/main.css', rootFontSize: 16 } },
    rules: RULES,
  },
  {
    files: ['apps/studio/src/**/*.{ts,vue}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: { 'better-tailwindcss': { cwd: 'apps/studio', entryPoint: 'src/css/main.css', rootFontSize: 16 } },
    rules: RULES,
  },
  {
    files: ['packages/core/src/**/*.{ts,vue}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: { 'better-tailwindcss': { cwd: 'packages/core', entryPoint: 'src/theme/theme.css', rootFontSize: 16 } },
    rules: RULES,
  },
];

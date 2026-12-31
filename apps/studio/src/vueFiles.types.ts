/**
 * What a `.vue` file exports, for plain TypeScript, which cannot read one: a component. ESLint's types read the
 * studio's `.ts` files so (its entry mounts `App.vue`); vue-tsc, which the type-check runs, reads each `.vue`
 * file's own types, and takes no notice of this.
 */
declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent;
  export default component;
}

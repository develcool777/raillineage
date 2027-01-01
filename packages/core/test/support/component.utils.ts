import UApp from '@nuxt/ui/components/App.vue';
import nuxtUi from '@nuxt/ui/vue-plugin';
import { cleanup, render } from '@testing-library/vue';
import type { Component } from 'vue';
import { defineComponent, h } from 'vue';
import type { ComponentProps } from 'vue-component-type-helpers';

/**
 * Renders a component as an app does, in plain Vue, nothing of Nuxt: with Nuxt UI's plugin installed
 * (`@nuxt/ui/vue-plugin`: the icons bundled, the page's head, the theme's colours), inside its `<UApp>`,
 * whose providers its menus, tooltips and overlays need, on a page cleared of the render before, as the
 * site's specs' are (`renderSuspended`). What it emits is heard through its `on…` props (`onCity` for
 * `city`), as the component is not the root rendered.
 *
 * @param component - The component.
 * @param props - Its props and its listeners.
 * @returns What Testing Library returns for the render.
 */
export const renderInApp = <C extends Component>(component: C, props: ComponentProps<C>): ReturnType<typeof render> => {
  cleanup();
  return render(defineComponent({ setup: () => () => h(UApp, null, { default: () => h(component, props) }) }), { global: { plugins: [nuxtUi] } });
};

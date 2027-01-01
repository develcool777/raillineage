import nuxtUi from '@nuxt/ui/vue-plugin';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from '~/App.vue';
import '~/css/main.css';
import { ROUTES } from '~/pages/pages.constants';

// The studio: its pages by their addresses, its stores, and Nuxt UI's plugin (the icons bundled, the
// page's head, the theme's colours), as a plain Vue app.
createApp(App)
  .use(createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes: ROUTES }))
  .use(createPinia())
  .use(nuxtUi)
  .mount('#app');

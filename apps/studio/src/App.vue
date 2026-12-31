<template>
  <!-- Nuxt UI's providers, which its menus, tooltips and overlays need, round the page at the address: each
       address's page made afresh, so a city's is mounted for it alone, as the site's are. -->
  <UApp>
    <RouterView v-slot="{ Component, route }">
      <component :is="Component" :key="route.path" />
    </RouterView>
  </UApp>
</template>

<script setup lang="ts">
  import UApp from '@nuxt/ui/components/App.vue';
  import { RouterView } from 'vue-router';
</script>

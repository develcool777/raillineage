<template>
  <!-- In the map's place: what is wrong, how to fix it, step by step, and where the city can still be read. -->
  <UEmpty
    variant="outline"
    icon="i-lucide-monitor-x"
    title="Your browser can't draw the map"
    description="The map needs your browser's 3D graphics (WebGL), and they're turned off or unavailable right now."
    class="bg-default max-w-lg">
    <template #body>
      <div class="flex flex-col items-center gap-4">
        <div class="text-toned text-left text-sm">
          <p class="text-highlighted mb-2 font-medium">To fix it</p>
          <ol class="flex list-decimal flex-col gap-2 pl-5">
            <li>
              Quit the browser fully and open it again: on a Mac with <UKbd value="command" /> <UKbd value="Q" />, not by closing its window; on a phone, close
              it from the app switcher. A browser whose graphics crashed keeps them off until it restarts.
            </li>
            <li>
              Turn graphics acceleration on, then relaunch the browser:
              <ul class="mt-1 flex flex-col gap-1">
                <li v-for="setting in SETTINGS" :key="setting.browsers">
                  <span class="text-highlighted">{{ setting.browsers }}:</span> {{ setting.path.join(' › ') }}
                </li>
              </ul>
            </li>
            <li>Turn off an extension that blocks WebGL, such as a privacy or anti-fingerprinting one, or open the page in a private window.</li>
            <li>Still no map? Try another browser.</li>
          </ol>
        </div>
        <p class="text-muted text-sm">The lines, stations and the rest beside the map still work.</p>
        <UButton :to="overview" label="Read its overview" icon="i-lucide-book-open-text" color="neutral" variant="outline" />
      </div>
    </template>
  </UEmpty>
</template>

<script setup lang="ts">
  defineProps<{
    /** The city's overview, to read with no map. */
    overview: string;
  }>();

  /** Where each browser keeps its graphics acceleration, menu by menu. */
  const SETTINGS = [
    { browsers: 'Chrome, Brave', path: ['Settings', 'System', 'Use graphics acceleration when available'] },
    { browsers: 'Edge', path: ['Settings', 'System and performance', 'Use graphics acceleration when available'] },
    {
      browsers: 'Firefox',
      path: ['Settings', 'General', 'Performance', 'untick "Use recommended performance settings"', 'tick "Use hardware acceleration when available"'],
    },
  ];
</script>

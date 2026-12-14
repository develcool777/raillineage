<template>
  <div class="flex flex-col gap-2 px-4 pb-6">
    <PanelSearch v-model="query" placeholder="Search lines" />
    <UEmpty v-if="groups.length === 0" icon="i-lucide-search-x" title="No line matches" description="Try another name." />
    <section v-for="group in groups" :key="group.network">
      <div class="flex items-center justify-between gap-2 px-2 pb-1">
        <h3 class="eyebrow text-muted truncate">{{ group.name }}</h3>
        <!-- The network's lines at once, its eye as each line's: open while every one shows. -->
        <UTooltip v-if="group.toggleable.length > 0" :text="groupToggleLabel(group)">
          <UButton
            :icon="allShown(group) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
            color="neutral"
            variant="ghost"
            size="xs"
            class="flex-none"
            :aria-pressed="allShown(group)"
            :aria-label="groupToggleLabel(group)"
            @click="emit('show', group.toggleable, !allShown(group))" />
        </UTooltip>
      </div>
      <ul role="list">
        <!-- A line hidden keeps its place, only named, faded, to be shown again. -->
        <li
          v-for="entry in group.entries"
          :key="entry.id"
          class="flex min-h-9 items-center"
          :class="{ 'opacity-40': !entry.shown, 'opacity-55': entry.shown && !isOpen(entry.id) }">
          <UButton
            v-if="group.toggleable.length > 0"
            :icon="entry.shown ? 'i-lucide-eye' : 'i-lucide-eye-off'"
            color="neutral"
            variant="link"
            size="sm"
            class="text-dimmed hover:text-highlighted w-8 flex-none justify-center"
            :aria-pressed="entry.shown !== null"
            :aria-label="entry.shown ? `Hide ${entry.name}` : `Show ${entry.name}`"
            @click="emit('show', [entry.id], !entry.shown)" />
          <ListRow v-if="entry.shown" class="min-w-0 flex-1" :class="{ 'pl-0': group.toggleable.length > 0 }" @click="emit('open', entry.id)">
            <span class="h-1.5 w-5.5 flex-none rounded-full" :style="{ background: lineColor(entry.color) }" />
            <span class="flex min-w-0 flex-1 flex-col py-1">
              <NameLabel :names="entry" class="text-highlighted text-sm leading-5 font-medium" />
              <!-- What of it is closed for works at the moment shown, and until when. -->
              <span v-for="note in notes.get(entry.id)" :key="note" class="text-muted mt-1 text-xs leading-4">{{ note }}</span>
            </span>
            <span class="text-muted flex-none text-xs tabular-nums">{{ entry.shown.opened === null ? 'Planned' : yearOf(entry.shown.opened) }}</span>
            <UIcon name="i-lucide-chevron-right" class="text-dimmed size-4 flex-none" />
          </ListRow>
          <span v-else class="flex min-w-0 flex-1 items-center gap-2.5">
            <span class="h-1.5 w-5.5 flex-none rounded-full" :style="{ background: lineColor(entry.color) }" />
            <NameLabel :names="entry" class="text-highlighted flex-1 py-1 text-sm leading-5 font-medium" />
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { pushTo } from '@raillineage/core/collection.utils';
  import { yearOf } from '@raillineage/core/date.utils';
  import type { ClosureInfo, LineInfo, NetworkChoice } from '@raillineage/network/facts.types';
  import type { LineId } from '@raillineage/schema/network.types';
  import { computed, ref } from 'vue';
  import type { LineGroup } from '~/features/explorer/lines/line.types';
  import { closureNote, lineGroups } from '~/features/explorer/lines/line.utils';
  import { lineColor } from '~/utils/format.utils';

  const props = defineProps<{
    /** The lines on the map. */
    lines: LineInfo[];
    /** Each network with the lines that may be shown or hidden: those hidden are listed after the rest. */
    choices: NetworkChoice[];
    /** The lines opened by the moment shown; `null` with no network open. */
    opened: ReadonlySet<LineId> | null;
    /** What is closed for works at the moment shown. */
    closures: ClosureInfo[];
  }>();
  const emit = defineEmits<{ show: [lines: LineId[], shown: boolean]; open: [line: LineId] }>();

  const query = ref('');

  const groups = computed(() => lineGroups(props.lines, props.choices, query.value));

  /** Each line's closures for works at the moment shown, in words. */
  const notes = computed(() => {
    const byLine = new Map<LineId, string[]>();
    for (const closure of props.closures) pushTo(byLine, closure.line.id, closureNote(closure));
    return byLine;
  });

  /**
   * Whether a line had opened by the date shown.
   *
   * @param line - The line.
   * @returns True once it had, or with no moment shown.
   */
  const isOpen = (line: LineId): boolean => props.opened === null || props.opened.has(line);

  /**
   * Whether every line of a group shows.
   *
   * @param group - The group.
   * @returns True if none is hidden.
   */
  const allShown = (group: LineGroup): boolean => props.choices.every(choice => choice.id !== group.network || choice.lines.every(line => line.shown));

  /**
   * What the group's eye does: hides its lines while all show, else shows them all.
   *
   * @param group - The group.
   * @returns The eye's label.
   */
  const groupToggleLabel = (group: LineGroup): string => (allShown(group) ? `Hide all ${group.name} lines` : `Show all ${group.name} lines`);
</script>

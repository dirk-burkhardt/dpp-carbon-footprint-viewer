<template>
  <div class="flex flex-col relative">
    <span
      v-if="props.explanation"
      :class="tooltipDirection[direction]"
      class="tooltip bg-black/10 px-2 rounded-full cursor-help absolute top-2 right-2 z-20"
      :data-tip="props.explanation"
    >?</span>
    <div class="relative z-10 grow min-w-0 p-4 flex items-center justify-center rounded-t-lg overflow-hidden break-words hyphens-auto">
      <slot></slot>
    </div>
    <router-link
      class="text-center text-sm font-normal btn btn-xs m-1"
      v-if="to"
      :to="props.to!"
    >
      {{ linkText }}
      <ChevronDoubleRightIcon class="h-4 inline-block" />
    </router-link>
  </div>
</template>
<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import {
  ChevronDoubleRightIcon
} from '@heroicons/vue/24/outline'

// Tailwind only generates classes written out in full, so the direction classes must not be put together at runtime.
// A missing class leaves the (invisible) tooltip centred above the icon, where it widens the page.
const tooltipDirection = {
  left: 'tooltip-left',
  right: 'tooltip-right',
  top: 'tooltip-top',
  bottom: 'tooltip-bottom',
} as const

const props = withDefaults(
  defineProps<{
    explanation?: string,
    direction?: "left" | "right" | "top" | "bottom",
    to?: RouteLocationRaw,
    linkText?: string,
  }>(),
  {
    explanation: undefined,
    direction: "right",
    to: undefined,
    linkText: "More info",
  }
);
</script>

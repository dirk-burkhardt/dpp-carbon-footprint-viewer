<template>
  <div class="grid grid-cols-[minmax(8rem,20rem)_1fr] gap-x-6 gap-y-1">
    <template v-for="(item, index) in items" :key="index">
      <template v-if="item.children">
        <h4 class="col-span-2 font-semibold mt-3">{{ item.label }}</h4>
        <RawElements class="col-span-2 pl-4" :elements="item.children" :aas-id="aasId" :submodel-id="submodelId" />
      </template>
      <template v-else>
        <div class="text-base-content/70 break-words">{{ item.label }}</div>
        <div class="break-words min-w-0">
          <a v-if="item.href" :href="item.href" target="_blank" rel="noopener noreferrer" class="link">{{ item.value }}</a>
          <template v-else>{{ item.value }}</template>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Submodel elements as they are, for submodels without own visualization: labels from displayName or idShort,
 * collections, lists and entities as nested sections. Empty elements are left out.
 */
import { computed } from 'vue'
import lang from '@/lib/i18n'
import { fileUrl, hasRawValues, humanize, rawKind, type RawElement } from '@/lib/api/details'

defineOptions({ name: 'RawElements' })

const props = defineProps<{ elements: RawElement[], aasId: string, submodelId: string }>()

type Item = { label: string, value?: string, href?: string, children?: RawElement[] }

function lastKey(reference: unknown): string | undefined {
  const keys = (reference as { keys?: { value: string }[] } | undefined)?.keys
  return keys?.length ? keys[keys.length - 1]!.value : undefined
}

function text(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined
  if (Array.isArray(value)) return lang(value as { language: string, text: string }[]) || undefined
  return String(value)
}

function toItem(element: RawElement, index: number): Item | undefined {
  const label = lang(element.displayName) || (element.idShort ? humanize(element.idShort) : `${index + 1}`)
  switch (rawKind(element)) {
    case 'container':
    case 'entity': {
      const children = (rawKind(element) === 'entity' ? element.statements : element.value) as RawElement[] | undefined
      if (children?.length && hasRawValues(children)) return { label, children }
      return element.globalAssetId ? { label, value: element.globalAssetId } : undefined
    }
    case 'property':
    case 'multiLanguage': {
      const value = text(element.value)
      return value === undefined ? undefined : { label, value }
    }
    case 'range':
      return element.min || element.max ? { label, value: `${element.min ?? ''} – ${element.max ?? ''}` } : undefined
    case 'file': {
      const path = text(element.value)
      if (!path) return undefined
      // Blobs hold the content itself (Base64), files a path or an address
      if (!/^(\/|https?:|file:|[\w.-]+\/)/i.test(path)) return { label, value: 'embedded data' }
      return { label, value: path.split('/').pop() || path, href: fileUrl(props.aasId, props.submodelId, path) }
    }
    case 'reference': {
      const value = lastKey(element.value)
      return value ? { label, value } : undefined
    }
    case 'relationship': {
      const first = lastKey(element.first)
      const second = lastKey(element.second)
      return first || second ? { label, value: `${first ?? '?'} → ${second ?? '?'}` } : undefined
    }
    default:
      return undefined
  }
}

const items = computed(() => props.elements.map(toItem).filter((item): item is Item => item !== undefined))
</script>

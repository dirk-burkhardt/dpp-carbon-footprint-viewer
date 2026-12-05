<template>
  <div class="px-6 pb-8">
    <BreadcrumbsBar class="pt-2" />
    <h1 class="text-2xl mt-4 mb-1">Submodel statistics</h1>
    <p v-if="data === undefined">Loading …</p>
    <p v-else-if="data === null">The statistics could not be loaded.</p>
    <template v-else>
      <p class="mb-6 opacity-80">
        How often the submodels occur in {{ data.shells }} shells: {{ data.shells - data.externalShells }} of the
        repository and {{ data.externalShells }} that were uploaded or loaded from a link. For the latter only the kinds
        of submodels are recorded when they are loaded; they stay counted after the files are deleted. A shell counts
        once per kind of submodel, even if it contains several of them.
      </p>
      <div class="grid gap-10 xl:grid-cols-2">
        <section>
          <h2 class="text-lg font-semibold mb-2">Supported submodels</h2>
          <table class="table table-sm">
            <thead><tr><th>Submodel</th><th>Shells</th><th class="text-right">Submodels</th><th>Versions</th></tr></thead>
            <tbody>
              <tr v-for="entry in data.supported" :key="entry.family">
                <td>{{ entry.name ?? entry.family }}<div class="text-xs opacity-70">{{ entry.idta }}</div></td>
                <td class="w-2/5">
                  <ShareBar :count="entry.shells" :total="data.shells" />
                  <div v-if="entry.externalShells" class="text-xs opacity-70">{{ entry.externalShells }} uploaded or linked</div>
                </td>
                <td class="text-right">
                  {{ entry.submodels }}
                  <div v-if="entry.emptyTemplates" class="text-xs opacity-70">{{ entry.emptyTemplates }} empty</div>
                </td>
                <td class="text-sm">{{ versions(entry.versions) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2 class="text-lg font-semibold mb-2">Not supported submodels</h2>
          <p v-if="!data.unsupported.length">All submodels of the repository are supported.</p>
          <table v-else class="table table-sm">
            <thead><tr><th>Submodel</th><th>Shells</th><th class="text-right">Submodels</th></tr></thead>
            <tbody>
              <tr v-for="(entry, index) in data.unsupported" :key="entry.semanticId ?? index">
                <td>
                  {{ entry.names.join(', ') || entry.template || 'without name' }}
                  <div class="text-xs opacity-70 break-all">{{ entry.semanticId ?? 'no semantic ID' }}</div>
                </td>
                <td class="w-2/5">
                  <ShareBar :count="entry.shells" :total="data.shells" />
                  <div v-if="entry.externalShells" class="text-xs opacity-70">{{ entry.externalShells }} uploaded or linked</div>
                </td>
                <td class="text-right">{{ entry.submodels }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Statistics of the submodels (route /statistics, not linked anywhere): which supported templates are provided most
 * often and which submodels are not supported yet, in the repository and in uploaded or linked shells.
 */
import { defineComponent, h } from 'vue'
import { computedAsync } from '@vueuse/core'
import apiConfig from '@/lib/apiConfig'
import BreadcrumbsBar from '@/components/BreadcrumbsBar.vue'

type Statistics = {
  shells: number
  externalShells: number
  supported: { family: string, name: string | null, idta: string | null, shells: number, externalShells: number, submodels: number, emptyTemplates: number, versions: Record<string, number> }[]
  unsupported: { semanticId: string | null, names: string[], template: string | null, shells: number, externalShells: number, submodels: number }[]
}

const data = computedAsync<Statistics | null | undefined>(async () => {
  try {
    const response = await fetch(`${apiConfig.assetAdministrationShellRepositoryUrl.replace(/\/+$/, '')}/products/statistics`, { cache: 'no-cache' })
    return response.ok ? ((await response.json()) as Statistics) : null
  } catch {
    return null
  }
}, undefined)

function versions(counts: Record<string, number>) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([version, count]) => `${version} (${count})`).join(', ')
}

// Number of shells with a bar for its share of all shells
const ShareBar = defineComponent({
  props: { count: { type: Number, required: true }, total: { type: Number, required: true } },
  setup(props) {
    return () => {
      const share = props.total ? props.count / props.total : 0
      return h('div', { class: 'flex items-center gap-2' }, [
        h('div', { class: 'grow h-3 bg-base-200 rounded-sm overflow-hidden' }, [
          h('div', { class: 'h-full bg-primary', style: { width: `${share * 100}%` } }),
        ]),
        h('span', { class: 'text-sm whitespace-nowrap w-24' }, `${props.count} (${Math.round(share * 100)} %)`),
      ])
    }
  },
})
</script>

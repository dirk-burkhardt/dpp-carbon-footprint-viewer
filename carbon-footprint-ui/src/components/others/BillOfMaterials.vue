<template>
  <p v-if="tree === undefined">Loading …</p>
  <p v-else-if="tree === null">The bill of materials could not be loaded.</p>
  <template v-else>
    <p class="mb-2">
      {{ rows.length - 1 }} components<template v-if="tree.archeType">, structure {{ tree.archeType }}</template>.
      Carbon footprints are the values declared in the component shells.
    </p>
    <table class="table table-sm">
      <thead>
        <tr><th>Component</th><th class="text-right">Quantity</th><th>Manufacturer</th><th>Product designation</th><th class="text-right">Declared CO2eq</th></tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows" :key="index">
          <td :style="{ paddingLeft: `${0.75 + row.depth * 1.25}rem` }">
            <!-- Components open in a new tab, so that the bill of materials stays open -->
            <a
              v-if="row.node.shellId && index > 0"
              class="link"
              target="_blank"
              :href="router.resolve({ name: 'visualization.single', params: { asset: encodeBase64(row.node.globalAssetId) }, query: preloadQuery }).href"
            >{{ row.name }}</a>
            <template v-else>{{ row.name }}</template>
          </td>
          <td class="text-right">{{ index > 0 ? (row.node.bulkCount ?? 1) : '' }}</td>
          <td>{{ row.node.nameplate?.manufacturerName }}</td>
          <td>{{ row.node.nameplate?.productDesignation }}</td>
          <td class="text-right whitespace-nowrap">
            {{ row.node.carbonFootprint?.footprints.length ? grams(row.node.carbonFootprint.summary.totalCo2eq, 'kg') : '' }}
          </td>
        </tr>
      </tbody>
    </table>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { computedAsync } from '@vueuse/core'
import { useRouter } from 'vue-router'
import lang from '@/lib/i18n'
import { encodeBase64 } from '@/lib/encoding'
import { grams } from '@/lib/util'
import { type ApiProductNode, type ApiProductTree, fetchProductTree } from '@/lib/api/details'

const props = defineProps<{ aasId: string }>()
const router = useRouter()
// External sources (links, uploads) are passed on, so that their components can be found in the new tab
const preloadQuery = computed(() => {
  const { preload } = router.currentRoute.value.query
  return preload ? { preload } : {}
})

const tree = computedAsync<ApiProductTree | null | undefined>(() => fetchProductTree(props.aasId), undefined)

const rows = computed(() => {
  const result: { node: ApiProductNode, depth: number, name: string }[] = []
  const visit = (node: ApiProductNode, depth: number) => {
    const name = lang(node.displayName.filter((d) => d.text).map((d) => ({ language: d.language ?? '', text: d.text! })))
      || node.idShort || node.entityIdShort || node.globalAssetId
    result.push({ node, depth, name })
    node.children.forEach((child) => visit(child, depth + 1))
  }
  if (tree.value) visit(tree.value.root, 0)
  return result
})
</script>

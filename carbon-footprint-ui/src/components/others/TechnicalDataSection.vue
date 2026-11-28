<template>
  <div v-for="(data, index) in technicalData" :key="data.submodelId ?? index" class="space-y-6">
    <div class="grid grid-cols-[minmax(8rem,20rem)_1fr] gap-x-6 gap-y-1">
      <template v-for="row in general(data)" :key="row[0]">
        <div class="text-base-content/70">{{ row[0] }}</div>
        <div class="break-words">{{ row[1] }}</div>
      </template>
    </div>
    <div v-for="area in [...data.areas, ...data.specificDescriptions]" :key="area.name ?? ''">
      <h3 class="font-semibold mb-1">{{ area.name ? humanize(area.name) : 'Properties' }}</h3>
      <table class="table table-sm">
        <thead><tr><th>Property</th><th>Value</th><th>Unit</th></tr></thead>
        <tbody>
          <template v-for="group in groups(area.properties)" :key="group.path">
            <tr v-if="group.path"><td colspan="3" class="font-semibold pt-3">{{ group.path }}</td></tr>
            <tr v-for="(property, row) in group.properties" :key="row">
              <td :class="{ 'pl-6': group.path }">{{ propertyName(property) }}</td>
              <td class="break-words whitespace-pre-line">{{ valueOf(property) }}</td>
              <td>{{ property.unit }}</td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <p v-if="data.textStatement" class="whitespace-pre-line">{{ data.textStatement }}</p>
  </div>
</template>

<script setup lang="ts">
import { type ApiTechnicalData, type ApiTechnicalProperty, humanize, propertyName } from '@/lib/api/details'

defineProps<{ technicalData: ApiTechnicalData[] }>()

function general(data: ApiTechnicalData): [string, string][] {
  const rows: [string, string | null | undefined][] = [
    ['Manufacturer', data.manufacturerName],
    ['Product designation', data.productDesignation],
    ['Article number', data.articleNumber],
    ['Order code', data.orderCode],
    ...data.classifications.map((c): [string, string] => [
      `Classification ${[c.system, c.version].filter(Boolean).join(' ')}`,
      [c.classId, c.className].filter(Boolean).join(' ')
    ]),
    ['Valid from', data.validDate],
    ['Template version', data.templateVersion],
  ]
  return rows.filter((row): row is [string, string] => !!row[1])
}

function valueOf(property: ApiTechnicalProperty) {
  if (property.value) return property.value
  if (property.min || property.max) return `${property.min ?? ''} – ${property.max ?? ''}`
  return ''
}

// Properties within collections are grouped under the path of the collection
function groups(properties: ApiTechnicalProperty[]) {
  const result: { path: string, properties: ApiTechnicalProperty[] }[] = []
  for (const property of properties.filter((p) => valueOf(p))) {
    const path = property.path.map(humanize).join(' › ')
    const last = result[result.length - 1]
    if (last && last.path === path) last.properties.push(property)
    else result.push({ path, properties: [property] })
  }
  return result
}
</script>

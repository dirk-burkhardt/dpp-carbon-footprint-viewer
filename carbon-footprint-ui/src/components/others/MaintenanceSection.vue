<template>
  <div v-for="(submodel, index) in maintenance" :key="submodel.submodelId ?? index" class="space-y-6">
    <p v-if="submodel.maintenanceFree">The product is maintenance-free.</p>
    <div v-for="(interval, i) in submodel.intervals" :key="interval.id ?? i">
      <h3 class="font-semibold mb-1">{{ interval.name || interval.id || `Interval ${i + 1}` }}</h3>
      <div class="grid grid-cols-[minmax(8rem,20rem)_1fr] gap-x-6 gap-y-1 mb-2">
        <template v-for="row in intervalRows(interval)" :key="row[0]">
          <div class="text-base-content/70">{{ row[0] }}</div>
          <div class="break-words">{{ row[1] }}</div>
        </template>
      </div>
      <table v-if="interval.steps.length" class="table table-sm">
        <thead><tr><th>Step</th><th>Instruction</th><th>Location</th><th>Duration</th><th>Tools, consumables, spare parts</th></tr></thead>
        <tbody>
          <tr v-for="(step, s) in interval.steps" :key="step.id ?? s">
            <td>{{ step.name || step.id || s + 1 }}</td>
            <td class="whitespace-pre-line">{{ step.instruction }}</td>
            <td>{{ step.localization }}</td>
            <td class="whitespace-nowrap">{{ quantity(step.duration) }}</td>
            <td>{{ [...step.tools, ...step.consumables, ...step.spareParts].map(use).join(', ') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-for="list in itemLists(submodel)" :key="list.title">
      <h3 class="font-semibold mb-1">{{ list.title }}</h3>
      <table class="table table-sm">
        <thead><tr><th>Name</th><th>Description</th><th>Supplier</th><th>Order code</th></tr></thead>
        <tbody>
          <tr v-for="(item, k) in list.items" :key="item.id ?? k">
            <td>
              <a v-if="item.link && /^https?:/i.test(item.link)" :href="item.link" target="_blank" rel="noopener noreferrer" class="link">{{ item.name || item.id }}</a>
              <template v-else>{{ item.name || item.id }}</template>
            </td>
            <td>{{ item.description }}</td>
            <td>{{ item.supplier }}</td>
            <td>{{ item.orderCode }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ApiItemUse, ApiMaintenance, ApiQuantity } from '@/lib/api/details'

defineProps<{ maintenance: ApiMaintenance[] }>()

type Interval = ApiMaintenance['intervals'][number]

function quantity(value: ApiQuantity | null | undefined) {
  return value?.value !== null && value?.value !== undefined ? `${value.value} ${value.unit ?? ''}`.trim() : ''
}

function use(item: ApiItemUse) {
  return [item.reference, item.quantity !== null && item.quantity !== undefined ? `× ${item.quantity} ${item.unit ?? ''}`.trim() : '']
    .filter(Boolean).join(' ')
}

function intervalRows(interval: Interval): [string, string][] {
  const rows: [string, string | number | null | undefined][] = [
    ['Interval', quantity(interval.interval)],
    ['Total working time', quantity(interval.totalWorkingTime)],
    ['Technicians', interval.technicians],
    ['Required qualification', interval.requiredQualification],
    ['Performed by', interval.contactCompany],
    ['Source', interval.source],
    ['Related standards', interval.relatedStandards],
    ['Safety regulations', interval.safetyRegulations],
  ]
  return rows.filter((row) => row[1] !== '' && row[1] !== null && row[1] !== undefined).map(([k, v]) => [k, String(v)])
}

function itemLists(submodel: ApiMaintenance) {
  return [
    { title: 'Tools', items: submodel.tools },
    { title: 'Consumables', items: submodel.consumables },
    { title: 'Spare parts', items: submodel.spareParts },
  ].filter((list) => list.items.length)
}
</script>

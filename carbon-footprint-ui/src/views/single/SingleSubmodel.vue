<template>
  <div class="m-4">
    <p v-if="sections === undefined || templates === undefined">Loading …</p>
    <template v-else>
      <h2 v-if="current" class="text-xl font-semibold mb-3">{{ current.label }}</h2>
      <p v-else>This submodel is not contained in the shell.</p>
      <template v-if="current">
        <template v-if="current.kind === 'unsupported'">
          <p class="mb-3">
            The shell also contains these submodels. The DPPviewer does not evaluate them (yet), so their data is not
            shown.
          </p>
          <table class="table table-sm">
            <thead><tr><th>Submodel</th><th>Template</th><th>Semantic ID</th></tr></thead>
            <tbody>
              <tr v-for="(submodel, index) in unsupported" :key="submodel.submodelId ?? index">
                <td>{{ submodel.idShort ? humanize(submodel.idShort) : submodel.submodelId }}</td>
                <td>{{ [submodel.idta, submodel.name, submodel.version].filter(Boolean).join(' ') || 'unknown' }}</td>
                <td class="break-all">{{ submodel.semanticId }}</td>
              </tr>
            </tbody>
          </table>
        </template>
        <BillOfMaterials v-else-if="current.kind === 'bill-of-materials'" :aas-id="aasId" />
        <p v-else-if="current.kind !== 'raw' && details === undefined">Loading …</p>
        <p v-else-if="current.kind !== 'raw' && !details">The data could not be loaded.</p>
        <TechnicalDataSection v-else-if="current.kind === 'technical-data'" :technical-data="details!.technicalData" />
        <DocumentationSection v-else-if="current.kind === 'documentation'" :documentation="details!.documentation" :aas-id="aasId" />
        <MaintenanceSection v-else-if="current.kind === 'maintenance'" :maintenance="details!.maintenance" />
        <template v-else-if="current.kind === 'raw'">
          <p v-if="raw === undefined">Loading …</p>
          <p v-else-if="!raw?.submodelElements?.length">The submodel contains no values.</p>
          <!-- Addresses left, a map of the named locations right -->
          <div v-else class="grid gap-6" :class="{ 'lg:grid-cols-2': addresses.length }">
            <RawElements :elements="raw.submodelElements" :aas-id="aasId" :submodel-id="current.submodelId!" />
            <div v-if="addresses.length" class="lg:sticky lg:top-4 self-start h-96">
              <div v-if="!externalServicesAllowed" class="h-full rounded-lg bg-base-200 flex flex-col items-center justify-center gap-2 p-4 text-center">
                <span>The map is loaded from an external server and needs your consent.</span>
                <button class="btn btn-sm" @click="openConsentDialog">Privacy settings</button>
              </div>
              <AddressesMap v-else class="h-full" :addresses="addresses" />
            </div>
          </div>
        </template>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * One supported submodel of the shell (tab of the left-hand navigation): nameplate, technical data, bill of
 * materials, documentation, maintenance or contact information.
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { computedAsync } from '@vueuse/core'
import type { loadFullAssetInfo } from '@/lib/util'
import { availableSections, fetchDetails, fetchRawSubmodel, fetchTemplates, findAddresses, humanize, unsupportedSubmodels } from '@/lib/api/details'
import RawElements from '@/components/others/RawElements.vue'
import AddressesMap from '@/components/others/AddressesMap.vue'
import { externalServicesAllowed, openConsentDialog } from '@/lib/consent'
import TechnicalDataSection from '@/components/others/TechnicalDataSection.vue'
import DocumentationSection from '@/components/others/DocumentationSection.vue'
import MaintenanceSection from '@/components/others/MaintenanceSection.vue'
import BillOfMaterials from '@/components/others/BillOfMaterials.vue'

const props = defineProps<{ info: Awaited<ReturnType<typeof loadFullAssetInfo>> }>()
const route = useRoute()

const aasId = computed(() => props.info.asset.id)
const templates = computedAsync(() => fetchTemplates(aasId.value), undefined)
const sections = computedAsync(() => availableSections(aasId.value), undefined)
const unsupported = computed(() => unsupportedSubmodels(templates.value))
const current = computed(() => sections.value?.find((s) => s.key === route.params.section))

const needsDetails = computed(() => current.value && !['raw', 'bill-of-materials', 'unsupported'].includes(current.value.kind))
const details = computedAsync(() => (needsDetails.value ? fetchDetails(aasId.value) : Promise.resolve(undefined)), undefined)
const raw = computedAsync(
  () => (current.value?.kind === 'raw' && current.value.submodelId ? fetchRawSubmodel(aasId.value, current.value.submodelId) : Promise.resolve(undefined)),
  undefined
)

const addresses = computed(() => (current.value?.kind === 'raw' ? findAddresses(raw.value?.submodelElements) : []))
</script>

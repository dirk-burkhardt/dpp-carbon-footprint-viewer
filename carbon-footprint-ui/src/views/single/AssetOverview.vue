<template>
  <div class="m-4 gap-4 grid grid-cols-6">
    <div class="card h-72 relative rounded-lg" v-if="props.info.address" :class="!thumbnailHidden ? 'col-span-4' : 'col-span-6'">
      <div class="absolute bottom-6 text-center left-0 right-0 z-10">
        <div class="inline-block m-auto bg-base-100/80 p-2 rounded-sm backdrop-blur">{{ info.address }}</div>
      </div>
      <figure class="grow">
        <!-- The map loads tiles from a third-party server and therefore needs consent -->
        <div v-if="!externalServicesAllowed" class="h-full w-full rounded-lg bg-base-200 shadow-xl flex flex-col items-center justify-center gap-2 p-4 text-center">
          <span>The map is loaded from an external server and needs your consent.</span>
          <button class="btn btn-sm" @click="openConsentDialog">Privacy settings</button>
        </div>
        <AddressMap
          v-else
          ref="map"
          class="rounded-lg overflow-hidden shadow-xl h-full"
          :street="info.address.street!"
          :city="info.address.city!"
          :state-county="info.address.stateCounty"
          :zipcode="info.address.zipcode!"
          :country-code="info.address.countryCode!" />
        <!--<div class="alert alert-success mx-4">Here would be a map which is currently deactivated.</div>-->
      </figure>
    </div>
    <AssetThumbnail
      @load="recenterMap"
      v-model="thumbnailHidden"
      :asset-id="info.asset.id"
      class="box-border h-72 overflow-hidden rounded-lg"
      :class="info.address ? 'col-span-2' : 'col-span-6'"
      alt="Asset Thumbnail" />
    <section class="col-span-6 lg:col-span-4">
      <h2 class="text-lg font-semibold mb-2">Key data</h2>
      <p v-if="details === undefined">Loading …</p>
      <div v-else-if="keyData.length" class="grid grid-cols-[minmax(8rem,16rem)_1fr] gap-x-6 gap-y-1">
        <template v-for="row in keyData" :key="row[0]">
          <div class="text-base-content/70">{{ row[0] }}</div>
          <div class="break-words">{{ row[1] }}</div>
        </template>
      </div>
      <p v-else>The shell contains no nameplate or technical data.</p>
    </section>
    <section class="col-span-6 lg:col-span-2">
      <h2 class="text-lg font-semibold mb-2">Carbon footprint</h2>
      <template v-if="co2eq !== undefined">
        <p class="text-3xl">{{ grams(co2eq, 'kg') }}</p>
        <p class="mb-3">{{ info.carbonFootprint ? 'declared for the asset' : 'calculated from the components' }}</p>
        <router-link class="btn btn-sm" :to="{ name: 'visualization.single.carbon', params: { asset: route.params.asset } }">Analyse the carbon footprint</router-link>
      </template>
      <p v-else>The shell and its components declare no carbon footprint.</p>
      <template v-if="documentCount">
        <h2 class="text-lg font-semibold mt-6 mb-2">Documents</h2>
        <p>
          {{ documentCount }} {{ documentCount === 1 ? 'document' : 'documents' }},
          <router-link class="link" :to="{ name: 'visualization.single.submodel', params: { asset: route.params.asset, section: 'documentation' } }">show</router-link>
        </p>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Overview of the asset: where it is made, how it looks and its essential data from nameplate and technical data,
 * with the carbon footprint as one figure. The analyses follow in the tabs of the left-hand navigation.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { computedAsync } from '@vueuse/core'
import { grams, type loadFullAssetInfo } from '@/lib/util'
import AddressMap from '@/components/AddressMap.vue'
import AssetThumbnail from '@/components/AssetThumbnail.vue'
import { externalServicesAllowed, openConsentDialog } from '@/lib/consent'
import { fetchDetails } from '@/lib/api/details'

const props = defineProps<{ info: Awaited<ReturnType<typeof loadFullAssetInfo>> }>()
const route = useRoute()

const thumbnailHidden = ref(true)
const map = ref<typeof AddressMap>()
function recenterMap() { map.value?.recenter() }
watch(thumbnailHidden, () => { nextTick(recenterMap) })

const details = computedAsync(() => fetchDetails(props.info.asset.id), undefined)

const co2eq = computed(() => props.info.carbonTree?.totalCo2eq ?? props.info.carbonFootprint?.totalCo2eq)

const documentCount = computed(() =>
  (details.value?.documentation ?? []).reduce((sum, submodel) => sum + submodel.documents.length, 0))

// Nameplate first; technical data adds what the nameplate does not state
const keyData = computed(() => {
  const nameplate = details.value?.nameplate
  const technical = details.value?.technicalData[0]
  const rows: [string, string | null | undefined][] = [
    ['Manufacturer', nameplate?.manufacturerName ?? technical?.manufacturerName],
    ['Product designation', nameplate?.productDesignation ?? technical?.productDesignation],
    ['Product family', nameplate?.productFamily],
    ['Article number', technical?.articleNumber],
    ['Order code', technical?.orderCode],
    ['Serial number', nameplate?.serialNumber],
    ['Year of construction', nameplate?.yearOfConstruction],
    ['Country of origin', nameplate?.countryOfOrigin],
    ...(technical?.classifications ?? []).map((c): [string, string] => [
      `Classification ${[c.system, c.version].filter(Boolean).join(' ')}`,
      [c.classId, c.className].filter(Boolean).join(' ')
    ]),
    ['Kind', props.info.description?.assetKind],
  ]
  return rows.filter((row): row is [string, string] => !!row[1])
})
</script>

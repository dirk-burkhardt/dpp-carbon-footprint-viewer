<script setup lang="ts">
import {
  allowedGrams,
  bestMatchingGrams,
  grams,
  loadFullAssetInfo,
  numberToString,
  pluralize,
  pluralizeWord
} from '@/lib/util'
import { computed } from 'vue'
import Co2InfoDiagram from '@/components/Co2InfoDiagram.vue'
import LifeCycleOverviewDiagram from '@/components/LifeCycleOverviewDiagram.vue'
import { storageRef } from '@/lib/storage'
import OverflowingInfo from '@/components/OverflowingInfo.vue'
import {
  type LifeCyclePhase,
  LifeCyclePhases,
  lifeCycleStageDescription
} from '@/lib/lifeCycleUtil'
import type CarbonTree from '@/lib/model/CarbonTree'
import TransportCarbonFootprintDiagram from '@/components/TransportCarbonFootprintDiagram.vue'
import KeyFigures from '@/components/KeyFigures.vue'

const props = defineProps<{ info: Awaited<ReturnType<typeof loadFullAssetInfo>>}>()



const co2eq = computed(() => {
  return {
    total: props.info.carbonTree?.totalCo2eq || props.info.carbonFootprint?.totalCo2eq,
    product: props.info.carbonTree?.productCo2eq || props.info.carbonFootprint?.productCo2eq,
    transport: props.info.carbonTree?.transportCo2eq || props.info.carbonFootprint?.transportCo2eq
  };
});

const unit = computed<typeof allowedGrams[number]>(() => bestMatchingGrams(Math.max(co2eq.value?.product || 0, co2eq.value?.transport || 0), "kg"));
const showFootprintText = storageRef("showFootprintText", true);

const lifeCyclePhases = computed(() => {
  const { coveredLifeCyclePhases } = props.info.carbonFootprint || props.info.carbonTree?.asset.footprint || { coveredLifeCyclePhases: undefined };
  if (coveredLifeCyclePhases) {
    return coveredLifeCyclePhases;
  }
  const { carbonTree } = props.info
  if (!carbonTree) {
    return new LifeCyclePhases();
  }
  const phases: LifeCyclePhase[] = [];
  carbonTree.forEach((tree: CarbonTree) => {
    if (tree.asset.footprint) {
      phases.push(...tree.asset.footprint.coveredLifeCyclePhases.phases);
      return false;
    }
    return true;
  });
  return new LifeCyclePhases(phases);
});
</script>
<template>
  <div class="m-4 gap-4 grid grid-cols-6">
    <KeyFigures
      class="col-span-6"
      :asset-id="info.asset.id"
      :total-co2eq="co2eq.total"
      :indicators="info.indicators"
      :carbon-tree="info.carbonTree"
    />
    <OverflowingInfo v-model="showFootprintText" class="col-span-2 rounded-b-none border-b-0">
      The Carbon Footprint of the whole asset is
      <strong>{{ grams(co2eq?.total || 0, "kg", unit) }}</strong>,
      with the production of the asset itself (also transport of sub-components) accounting for
      <strong>{{ grams(co2eq?.product || 0, "kg", unit) }}</strong>
      and with <strong>{{ grams(co2eq?.transport || 0, "kg", unit) }}</strong> accounting for the transport of the
      asset itself.
    </OverflowingInfo>
    <OverflowingInfo v-model="showFootprintText" class="col-span-4 rounded-b-none border-b-0">
      The asset was transported
      <strong>{{ numberToString(info.carbonFootprint?.transport.length || 0) }}</strong>
      {{ pluralizeWord(info.carbonFootprint?.transport.length || 0, "time") }}
      which added up to a total of
      <strong>{{ grams(co2eq?.transport || 0, "kg", unit) }}</strong> (not accounting for the
      transport of sub-components). Below diagram shows the transport emissions divided by each trip the
      asset took<span v-if="info.carbonFootprint?.transport.some((c) => c.co2eq === 0)">
      except for the <strong>{{ pluralize(info.carbonFootprint?.transport.filter((c) => c.co2eq === 0).length, "trip") }}</strong>
      without emissions</span>.
    </OverflowingInfo>
    <div class="col-span-2 row-span-3 flex p-2 alert -mt-4 rounded-t-none border-t-0 bg-base-200/20" v-if="info.carbonTree || info.carbonFootprint">
      <Co2InfoDiagram :carbon-tree-or-footprint="(info.carbonTree || info.carbonFootprint)!" direction="left" class="h-full grow rounded-lg overflow-hidden" />
    </div>
    <div class="col-span-4 flex p-2 alert -mt-4 rounded-t-none border-t-0 bg-base-200/20">
      <TransportCarbonFootprintDiagram :aas-id="info.asset.id" class="h-full grow rounded-lg overflow-hidden" direction="left" />
    </div>
    <OverflowingInfo v-model="showFootprintText" class="col-span-4 rounded-b-none border-b-0">
      <strong class="capitalize">{{ numberToString(lifeCyclePhases.stages.length) }}</strong> {{ pluralizeWord(lifeCyclePhases.stages.length, "life cycle stage") }} of this
      asset {{ pluralizeWord(lifeCyclePhases.stages.length, "is", "are") }} known ({{ lifeCyclePhases.stages.map(s => `'${s} - ${lifeCycleStageDescription[s]}'`).join(", ") }}).
      The diagram shows the <strong>{{ grams(co2eq?.product || 0, "kg", unit) }}</strong> emissions divided into each life cycle stage.
      The life cycle stages exclude the direct transport emissions of this asset but include the indirect
      transport emissions of sub-components.
    </OverflowingInfo>
    <div class="col-span-4 flex p-2 alert -mt-4 rounded-t-none border-t-0 bg-base-200/20">
      <LifeCycleOverviewDiagram :aas-id="info.asset.id" class="h-full grow rounded-lg overflow-hidden" direction="left" />
    </div>
  </div>
</template>

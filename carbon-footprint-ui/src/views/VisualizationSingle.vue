<script setup lang="ts">
/**
 * Single Asset Analysis
 */
import { useRoute } from 'vue-router'
import { type Component, computed, inject, type Ref } from 'vue'
import { diffToString, generateColor, loadFullAssetInfo, simulationFromRoute } from '@/lib/util'
import { computedAsync } from '@vueuse/core'
import { BackOnErrorHandler, currentLoadError } from '@/lib/BackOnErrorHandler'
import LoadFailed from '@/components/layout/LoadFailed.vue'
import { assetIdMapKey } from '@/lib/injectionKeys'
import { AssetIdMap } from '@/lib/AssetIdMap'
import BreadcrumbsBar from '@/components/BreadcrumbsBar.vue'
import {
  ChartBarSquareIcon,
  ChevronDoubleRightIcon,
  ChevronDoubleLeftIcon,
  CloudIcon,
  CubeIcon,
  CubeTransparentIcon,
  PuzzlePieceIcon,
  ArrowPathIcon,
  CalculatorIcon,
  DocumentTextIcon,
  InformationCircleIcon,
  IdentificationIcon,
  AdjustmentsHorizontalIcon,
  RectangleStackIcon,
  WrenchScrewdriverIcon,
  UserGroupIcon,
  ArrowPathRoundedSquareIcon,
  EllipsisHorizontalCircleIcon
} from '@heroicons/vue/24/outline'
import { availableSections } from '@/lib/api/details'
import type { RouteLocationRaw } from 'vue-router'
import InfoBox from '@/components/InfoBox.vue'
import MobileAssetView from '@/components/MobileAssetView.vue'
import { isMobile, showDesktopViewsAnyway } from '@/lib/viewport'
import { storageRef } from '@/lib/storage'
// PresentationChartBarIcon CircleStackIcon CogIcon
const route = useRoute();
const idMap = inject<Ref<AssetIdMap>>(assetIdMapKey);

// All information regarding an asset, incl. footprint infromation
const info = computedAsync<Awaited<ReturnType<typeof loadFullAssetInfo> | undefined>>(async () => {
  // When navigating away (e.g. via the breadcrumbs) the route changes before this view is unmounted and the
  // parameter is missing; loading would then fail with an error about an undefined asset
  const asset = route.params.asset;
  if (!idMap?.value || typeof asset !== 'string' || !asset) {
    return undefined;
  }
  return BackOnErrorHandler.bind(loadFullAssetInfo(asset, idMap.value, "url-", () => {}, simulationFromRoute(route)), (e) => {
    if (e.status === 422) {
      return "The URL to the asset is invalid or does not point to a valid asset";
    }
    if (e.status === 404) {
      return "The asset could not be found";
    }
    return "An error occurred while loading the asset";
  });
}, undefined)

// Navigation: overview, carbon footprint and one tab per supported submodel contained in the shell.
// Soft hyphens (\u00ad) let long labels break in the collapsed navigation.
const CARBON_ROUTES = ['visualization.single.carbon', 'visualization.single.components', 'visualization.single.simulation',
  'visualization.single.lifecycle', 'visualization.single.estimates']
const isCarbonView = computed(() => CARBON_ROUTES.includes(String(route.name)))
const hasCarbonFootprint = computed(() => !!(info.value?.carbonFootprint || info.value?.carbonTree))
const sections = computedAsync(async () => (info.value ? availableSections(info.value.asset.id) : []), [])

const SECTION_NAV: Record<string, { icon: Component, label: string, description: string }> = {
  'nameplate': { icon: IdentificationIcon, label: 'Name\u00adplate', description: 'Manufacturer, markings and identification of the product.' },
  'battery-nameplate': { icon: IdentificationIcon, label: 'Battery Name\u00adplate', description: 'Nameplate of the battery passport.' },
  'technical-data': { icon: AdjustmentsHorizontalIcon, label: 'Tech\u00adnical Data', description: 'All properties of the product with values and units.' },
  'bill-of-materials': { icon: RectangleStackIcon, label: 'Bill of Mate\u00adrials', description: 'Which components is the product made of, and how many?' },
  'documentation': { icon: DocumentTextIcon, label: 'Docu\u00admen\u00adtation', description: 'Manuals, data sheets and certificates to download.' },
  'maintenance': { icon: WrenchScrewdriverIcon, label: 'Mainte\u00adnance', description: 'Intervals, steps, tools and spare parts.' },
  'contact-information': { icon: UserGroupIcon, label: 'Contact', description: 'Contact persons and addresses.' },
  'others': { icon: EllipsisHorizontalCircleIcon, label: 'Others', description: 'Further submodels the DPPviewer does not support yet.' },
}

const navItems = computed(() => {
  const asset = route.params.asset
  const items: { key: string, icon: Component, label: string, description: string, to: RouteLocationRaw, active: boolean }[] = [{
    key: 'overview', icon: InformationCircleIcon, label: 'Overview', description: 'What is this product? Its essential data at a glance.',
    to: { name: 'visualization.single', params: { asset } }, active: route.name === 'visualization.single'
  }]
  const sectionItem = (section: (typeof sections.value)[number]) => {
    const nav = SECTION_NAV[section.key.replace(/-\d+$/, '')] ?? { icon: DocumentTextIcon, label: section.label, description: '' }
    return {
      key: section.key, ...nav, label: section.key.match(/-\d+$/) ? `${nav.label} ${section.key.split('-').pop()}` : nav.label,
      to: { name: 'visualization.single.submodel', params: { asset, section: section.key } },
      active: route.name === 'visualization.single.submodel' && route.params.section === section.key
    }
  }
  // The nameplate comes right after the overview, before the carbon footprint
  const isNameplate = (key: string) => /^(battery-)?nameplate(-\d+)?$/.test(key)
  items.push(...sections.value.filter((s) => isNameplate(s.key)).map(sectionItem))
  if (hasCarbonFootprint.value) {
    items.push({
      key: 'carbon', icon: CloudIcon, label: 'Carbon Foot\u00adprint', description: 'Emissions of the product, its components and life cycle, and estimates.',
      to: { name: 'visualization.single.carbon', params: { asset } }, active: isCarbonView.value
    })
  }
  items.push(...sections.value.filter((s) => !isNameplate(s.key)).map(sectionItem))
  return items
})

const carbonTabs = computed(() => [
  { name: 'visualization.single.carbon', label: 'Overview', icon: ChartBarSquareIcon },
  { name: 'visualization.single.components', label: 'Components', icon: PuzzlePieceIcon },
  { name: 'visualization.single.lifecycle', label: 'Life Cycles', icon: ArrowPathRoundedSquareIcon },
  { name: 'visualization.single.estimates', label: 'Estimates', icon: CalculatorIcon },
].map((tab) => ({ ...tab, active: tab.name === route.name || (tab.name === 'visualization.single.components' && isComponentsView.value) })))

// Whether to show the large version of the left-hand tabs
const expandTabs = storageRef('expandPageTabs', true);

// Components and the simulation share one place in the navigation; a switch below the component counts changes
// between them. Without components there is nothing to simulate.
const isComponentsView = computed(() => route.name === 'visualization.single.components' || route.name === 'visualization.single.simulation')
const hasComponents = computed(() => (info.value?.carbonTree?.connectionsArray.length ?? 0) > 0)

// Whether this asset currently includes simulated values
const showSimulation = computed(() => info.value?.carbonTree?.hasChanges && route.name !== "visualization.single.simulation")
</script>

<template>
  <div class="px-4 py-1 bg-base-100 border-b border-base-300 relative z-30">
    <BreadcrumbsBar />
  </div>
  <LoadFailed v-if="currentLoadError" :message="currentLoadError" />
  <!-- Small screens: compact view without the analyses that need a large screen -->
  <template v-else-if="isMobile && !showDesktopViewsAnyway">
    <MobileAssetView v-if="info" :info="info" />
    <div v-else class="p-4 space-y-3">
      <div class="skeleton h-20 w-full"></div>
      <div class="skeleton h-48 w-full"></div>
    </div>
  </template>
  <div class="flex w-full grow" v-else>
    <!-- Left hand tabs -->
    <!-- Fixed width: the separator to the content must not move when switching views -->
    <div class="page-tabs pt-10 pb-4 shrink-0" :class="expandTabs ? 'w-72' : 'w-28 page-tabs-collapsed'">
      <button class="absolute right-2 top-3" :title="expandTabs ? 'Collapse' : 'Expand'" @click="expandTabs = !expandTabs"><ChevronDoubleRightIcon class="w-4" v-if="!expandTabs" /><ChevronDoubleLeftIcon class="w-4" v-else /></button>
      <div class="page-tabs-container" v-if="info">
        <router-link
          v-for="item in navItems"
          :key="item.key"
          class="page-tab"
          :class="{ 'active': item.active }"
          :to="item.to"
        >
          <div class="page-tab-container">
            <component :is="item.icon" class="mx-auto mb-1 text-base-content" :class="navItems.length > 5 ? 'h-7' : 'h-10'" />
            <div class="text-base-content">
              <strong>{{ item.label }}</strong>
              <div class="text-sm" :class="{ 'hidden': !expandTabs }">{{ item.description }}</div>
            </div>
          </div>
        </router-link>
      </div>
    </div>

    <!-- Content -->
    <div class="grow min-w-0 flex flex-col">
      <!-- General information present on all sites -->
      <Transition>
        <div class="m-4 gap-4 grid grid-cols-6 duration-200 absolute" v-if="!info">
          <div class="col-span-6 gap-2 flex">
            <div class="skeleton size-8 rounded-sm inline-block p-1"></div>
            <div>
              <div class="skeleton col col-span-2 h-6 w-52 mt-1"></div>
              <div class="skeleton col-span-2 h-5 mt-2 w-44"></div>
              <div class="mt-3 skeleton h-5 w-72"></div>
              <div class="mt-1 skeleton h-5 w-64"></div>
              <div class="mt-1 skeleton h-5 w-72"></div>
            </div>
          </div>
          <div class="skeleton col-span-6 bg-gray-100 h-96"></div>
        </div>
      </Transition>
      <Transition>
        <div class="m-4 gap-4 grid grid-cols-6 duration-200" v-if="info">
          <div class="col-span-4 gap-2 flex">
            <CubeTransparentIcon v-if="info.description?.assetKind === 'Type'" class="size-8 rounded-sm inline-block p-1 text-gray-800" :style="`background: ${generateColor(info.asset.id)}`" />
            <CubeIcon v-else class="size-8 rounded-sm inline-block p-1 text-gray-800" :style="`background: ${generateColor(info.asset.id)}`" />
            <div>
              <h1 class="col col-span-2 text-2xl">
                {{ info.description?.name }}
                <template v-if="isCarbonView">
                <span v-if="info.carbonFootprint" class="badge badge-success text-success-content">carbon footprint provided</span>
                <span v-else-if="info.carbonTree" class="badge badge-warning text-warning-content">carbon footprint calculated from sub-components</span>
                <span v-else class="badge badge-error text-error-content">no carbon footprint data</span>
                </template>
              </h1>
              <h2 v-if="info.description?.idShort" class="col-span-2 font-mono text-sm">{{ info.description.idShort }}</h2>
              <p class="pt-3 ital" v-if="info.description?.description">{{ info.description.description }}</p>
            </div>
          </div>
          <template v-if="isCarbonView && info.carbonTree">
            <InfoBox
              class="col-span-1 text-center bg-base-200 rounded-lg p-4"
              explanation="Only components directly attached to this asset"
              direction="left"
            >
              <span class="text-3xl leading-4">
                {{ info.carbonTree.directComponentsCount }}
                <span class="text-xs" v-if="info.carbonTree.directComponentsCountDiff !== 0">
                  {{ diffToString(info.carbonTree.directComponentsCountDiff) }}
                </span>
              </span><br />
              direct sub-components
            </InfoBox>
            <InfoBox
              class="col-span-1 text-center bg-base-200 rounded-lg p-4"
              explanation="All components this asset and all its components are made of"
              direction="left"
            >
              <span class="text-3xl leading-4">{{ info.carbonTree.allComponentsCount }}
                <span class="text-xs" v-if="info.carbonTree.allComponentsCountDiff !== 0">
                  {{ diffToString(info.carbonTree.allComponentsCountDiff) }}
                </span>
              </span><br />
              overall sub-components
            </InfoBox>
          </template>
          <InfoBox
            class="col-span-2 text-center bg-base-200 rounded-lg flex align-middle"
            explanation="There are no components attached to this component"
            direction="left"
            v-else-if="isCarbonView"
          >
            <div>
              <span class="text-3xl">standalone</span><br />
              without sub-components
            </div>
          </InfoBox>
          <!-- Switch between the component analysis and the simulation of component changes -->
          <div v-if="isComponentsView" class="col-start-5 col-span-2 flex justify-end">
            <div class="join" :title="hasComponents ? undefined : 'This asset has no components that could be simulated'">
              <router-link
                class="btn btn-sm join-item"
                :class="{ 'btn-primary': route.name === 'visualization.single.components' }"
                :to="{ name: 'visualization.single.components', params: { asset: route.params.asset } }"
              >
                <PuzzlePieceIcon class="h-4" /> Components
              </router-link>
              <router-link
                v-if="hasComponents"
                class="btn btn-sm join-item"
                :class="{ 'btn-primary': route.name === 'visualization.single.simulation' }"
                :to="{ name: 'visualization.single.simulation', params: { asset: route.params.asset } }"
              >
                <ArrowPathIcon class="h-4" /> Simulation
              </router-link>
              <button v-else type="button" class="btn btn-sm join-item" disabled>
                <ArrowPathIcon class="h-4" /> Simulation
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Analyses of the carbon footprint, switched with tabs -->
      <div v-if="info && isCarbonView" role="tablist" class="tabs tabs-lift tabs-lg mx-4 mt-2">
        <router-link
          v-for="tab in carbonTabs"
          :key="tab.name"
          role="tab"
          class="tab gap-2"
          :class="{ 'tab-active text-primary font-semibold': tab.active }"
          :to="{ name: tab.name, params: { asset: route.params.asset } }"
        >
          <component :is="tab.icon" class="h-5" /> {{ tab.label }}
        </router-link>
      </div>

      <!-- Bar indicating that this is a simulation -->
      <Transition>
        <div class="sticky top-2 duration-200 px-4 z-30" v-if="showSimulation">
          <div class="alert alert-warning shadow-sm">
            <strong>Simulation</strong>
            <span>
              The values of this asset are being simulated. To view which changes were made, click
              <router-link class="btn btn-outline btn-sm" :to="{ name: 'visualization.single.simulation', params: { asset: route.params.asset } }">here</router-link>.
            </span>
          </div>
        </div>
      </Transition>

      <!-- CONTENT -->
      <router-view v-slot="{ Component }" v-if="info">
        <component :is="Component" :info="info" />
      </router-view>

      <!-- Debug information, at the bottom of the window if the content is short -->
      <div class="grid grid-cols-6 gap-4 m-4 mt-auto" v-if="info">
        <div class="collapse col-span-6 bg-base-200/30">
          <input type="checkbox" />
          <div class="collapse-title">Debug Info</div>
          <div class="collapse-content grid grid-cols-2 gap-2">
            <div class="col-span-1 overflow-x-scroll">
              <h2 class="text-2xl">Asset JSON</h2>
              <pre>{{ info.asset }}</pre>
            </div>
            <div class="col-span-1 overflow-x-scroll">
              <h2 class="text-2xl">Submodel JSON</h2>
              <pre>{{ info.submodels?.json() }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

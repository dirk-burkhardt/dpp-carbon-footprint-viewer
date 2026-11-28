<script setup lang="ts">
import {
  type RouteLocation,
  type RouteLocationRaw,
  useRouter
} from 'vue-router'
import { computed } from 'vue'
import { ArrowLeftIcon } from '@heroicons/vue/24/outline'
import { assetSelectionQuery } from '@/lib/assetSelectionState'

const router = useRouter();
const routesByPath = Object.fromEntries(router.getRoutes().map((r) => [r.path, r]))
const routesByName = Object.fromEntries(router.getRoutes().map((r) => [r.name, r]))
const terminusRoute = routesByPath["/"];
if (!terminusRoute) {
  console.error("Breadcrumbs terminus not correctly set")
}
// Shared external sources stay part of the link back
function preloadQuery() {
  const { preload } = router.currentRoute.value.query;
  return preload ? { preload } : {};
}

function label(route: { meta: RouteLocation['meta'] }, location: RouteLocation, asAncestor: boolean): string {
  const { breadcrumb, groupBreadcrumb } = route.meta;
  if (asAncestor && groupBreadcrumb) {
    return groupBreadcrumb;
  }
  return typeof breadcrumb === "function" ? breadcrumb(location) : (breadcrumb ?? "");
}

const routePath = computed(() => {
  let c: RouteLocation = router.currentRoute.value;
  const p: [RouteLocationRaw, string][] = [
    [c, label(c, c, false)]
  ];
  // The view opens a group (e.g. the overview tab of the carbon footprint): the group comes first
  if (c.meta.groupBreadcrumb) {
    p.unshift([c, c.meta.groupBreadcrumb]);
  }
  while (c.meta.back) {
    let { back } = c.meta;
    if (typeof back !== "string" && typeof back !== "function" && typeof back !== "object") {
      console.error("Could not build breadcrumb path, terminating early");
      break;
    }
    if (typeof back === "function") {
      back = back(router.resolve(p[0][0]));
    }
    if (typeof back === "string") {
      back = { name: back };
    }
    const routeLocation = back as RouteLocation;
    if (!routeLocation.name && !routeLocation.path) {
      console.error("Could not build breadcrumb path, terminating early");
      break;
    }
    const backRoute: RouteLocation = routeLocation.path ? routesByPath[routeLocation.path] : routesByName[routeLocation.name!];
    p.unshift([routeLocation, label(backRoute, router.resolve(routeLocation), true)]);
    c = backRoute;
  }
  if (c.path !== terminusRoute.path) {
    p.unshift([terminusRoute, label(terminusRoute, router.resolve(terminusRoute.path), true)]);
  }
  // The asset selection opens the tab it showed last (e.g. "External assets"), keeping loaded sources
  return p.map(([location, label], i): [RouteLocationRaw, string] => {
    const isSelection = i < p.length - 1 && router.resolve(location).name === 'home';
    return isSelection
      ? [{ name: 'home', query: { ...preloadQuery(), ...assetSelectionQuery() } }, label]
      : [location, label];
  });
})

// Ziel des Zurück-Pfeils: der vorletzte Eintrag der Brotkrümel
// Entries that lead to the current page itself (group and its overview) are skipped
const backRoute = computed(() => {
  const current = router.currentRoute.value.path;
  const earlier = routePath.value.slice(0, -1).filter(([location]) => router.resolve(location).path !== current);
  return earlier.length ? earlier[earlier.length - 1][0] : undefined;
})
</script>
<template>
  <div class="flex items-center gap-2">
    <router-link v-if="backRoute" :to="backRoute" class="btn btn-ghost btn-sm btn-square" title="Back">
      <ArrowLeftIcon class="h-5" />
    </router-link>
    <div class="breadcrumbs">
      <ul>
        <li v-for="([route, breadcrumb], i) of routePath" :key="i"><router-link :to="route">{{ breadcrumb }}</router-link></li>
      </ul>
    </div>
  </div>
</template>

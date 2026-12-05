<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import StatusIndicator from '@/components/layout/StatusIndicator.vue'
import ProblemPanel from '@/components/layout/ProblemPanel.vue'
import '@/lib/problems'
import { externalShellIds } from '@/lib/search'
import { storageRef } from '@/lib/storage'
import { type Component, computed, onUnmounted, provide, ref, watch } from 'vue'
import { allDescriptionsFromApi } from '@/lib/api/registry'
import { ErrorClient } from '@/lib/ErrorDataHandler'
import { darkModeKey, shellDescriptionsKey, assetIdMapKey, externalShellsKey, helpBarKey } from '@/lib/injectionKeys'
import { computedAsync } from '@vueuse/core'
import { AssetIdMap } from '@/lib/AssetIdMap'
import shellRepo from '@/lib/api/shells'
import type { components } from '@/lib/api/AssetAdministrationShellRepository'
import GlobalContextMenuComponent from '@/components/GlobalContextMenuComponent.vue'
import HelpBar from '@/components/HelpBar.vue'
import { decodeBase64, encodeBase64 } from '@/lib/encoding'
import DesktopOnlyNotice from '@/components/layout/DesktopOnlyNotice.vue'
import ConsentDialog from '@/components/layout/ConsentDialog.vue'
import { isMobile, showDesktopViewsAnyway } from '@/lib/viewport'
import { externalLinksAllowed, fetchRawUploadLimits, isUploadUrl, uploadIdFromUrl, uploadInfos } from '@/lib/api/uploads'
import {
  addExternalSource,
  externalSources,
  hasExternalSource,
  pruneExpiredSources,
  setSourceTtl,
  wasExpired,
} from '@/lib/externalSources'


const router = useRouter();

// Theming
const lightThemeName = "corporate";
const darkThemeName = "business";
const useDarkTheme = storageRef<boolean>("darkTheme", window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : false);
provide(darkModeKey, useDarkTheme);
watch(useDarkTheme, () => {
  document.documentElement.dataset.theme = useDarkTheme.value ? darkThemeName : lightThemeName;
}, { immediate: true });

// Shell information
const shellDescriptions = computedAsync(
  async () => allDescriptionsFromApi(),
  [],
  { onError(e: any) { ErrorClient.add(e.toString()) } })
provide(shellDescriptionsKey, shellDescriptions);

// AAS information
const assetIdMap = ref(new AssetIdMap());
watch(shellDescriptions, (descriptions) => {
  for (const description of descriptions) {
    assetIdMap.value.add({
      id: description.id,
      idShort: description.idShort,
      globalAssetId: description.globalAssetId,
    })
  }
})
provide(assetIdMapKey, assetIdMap);

const externalShells = ref<{ [url: string]: null | string | components["schemas"]["AssetAdministrationShell"][] }>({});  // null = loading, string = error message, otherwise the shell
provide(externalShellsKey, externalShells);

// Links and uploads of this browser (kept in the browser storage until they expire) and those of the route
// parameter "preload" (shared links). Sources only known from the route are remembered as well.
const preloadUrls = computed(() => {
  const encoded = router.currentRoute.value.query.preload || [];
  return ((Array.isArray(encoded) ? encoded : [encoded]) as string[]).map(decodeBase64);
});
// Links to shell files may be disabled on the server; uploads are handled separately
const linksAllowed = ref<boolean | undefined>(undefined);
externalLinksAllowed().then((allowed) => { linksAllowed.value = allowed; });
watch([preloadUrls, linksAllowed], ([urls, allowed]) => {
  if (allowed === undefined) {
    return;
  }
  for (const url of urls) {
    if (!hasExternalSource(url) && !wasExpired(url) && (allowed || isUploadUrl(url))) {
      addExternalSource(url);
    }
  }
}, { immediate: true });

// Direct link to a shell file: /?url=<address of an .aasx, .aas.json or .aas.xml file>. The address should be
// percent-encoded (encodeURIComponent), so that its own query survives; Base64 (URL-safe) is accepted too.
// The first shell of the file opens; the file stays among the external assets like an added link.
function decodeDirectUrl(value: string): string | undefined {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  try {
    const decoded = decodeBase64(value.replace(/-/g, '+').replace(/_/g, '/'));
    return /^https?:\/\//i.test(decoded) ? decoded : undefined;
  } catch {
    return undefined;
  }
}
const directUrl = computed(() => {
  const value = router.currentRoute.value.query.url;
  return typeof value === 'string' && value ? (decodeDirectUrl(value.trim()) ?? null) : undefined;
});
watch([directUrl, linksAllowed], ([url, allowed]) => {
  if (url === undefined || allowed === undefined) {
    return;
  }
  if (url === null || !allowed) {
    ErrorClient.add({
      message: url === null ? 'The parameter "url" is not a valid web address' : 'Loading shells from links is disabled on this server',
      details: String(router.currentRoute.value.query.url),
    });
    const { url: _url, ...query } = router.currentRoute.value.query;
    void router.replace({ query });
    return;
  }
  addExternalSource(url);
}, { immediate: true });
watch(() => (directUrl.value ? externalShells.value[directUrl.value] : undefined), (shells) => {
  const url = directUrl.value;
  if (!url || shells === undefined || shells === null) {
    return;
  }
  if (typeof shells === 'string' || !shells.length) {
    // Shown with the link under "External assets"
    void router.replace({ name: 'home', query: { assets: 'external', preload: [encodeBase64(url)] } });
    return;
  }
  const first = shells[0]!;
  void router.replace({
    name: 'visualization.single',
    params: { asset: encodeBase64(first.assetInformation.globalAssetId || first.id) },
    query: { preload: [encodeBase64(url)] },
  });
});
const activeSourceUrls = computed(() => [...new Set([
  ...externalSources.value.map((s) => s.url),
  ...preloadUrls.value.filter((url) => !wasExpired(url)),
])]);

// Expired sources disappear from the list; the server deletes them at the same time
fetchRawUploadLimits().then((limits) => limits && setSourceTtl(limits.ttlSeconds));
const pruneTimer = window.setInterval(pruneExpiredSources, 60_000);
pruneExpiredSources();
onUnmounted(() => window.clearInterval(pruneTimer));

// Load the shells of all external sources
watch(activeSourceUrls, (urls) => {
  const removeUrls = new Set(Object.keys(externalShells.value));
  for (const url of urls) {
    if (url in externalShells.value) {
      removeUrls.delete(url);
      continue;
    }
    externalShells.value[url] = null;
    shellRepo.externalShell(url).then((assets) => {
      if (assets && Array.isArray(assets)) {
        for (const asset of assets) {
          assetIdMap?.value.add({
            id: asset.id,
            idShort: asset.idShort,
            globalAssetId: asset.assetInformation.globalAssetId,
            specificAssetIds: asset.assetInformation.specificAssetIds?.map((i) => i.value)
          })
        }
        externalShells.value[url] = assets;
        // Uploads expire at the time the server reports
        const info = isUploadUrl(url) ? uploadInfos[uploadIdFromUrl(url)] : undefined;
        if (info) {
          addExternalSource(url, Date.parse(info.expiresAt));
        }
      }
    }).catch((e) => {
      if (isUploadUrl(url) && e.status === 404) {
        externalShells.value[url] = "The uploaded file is no longer available on the server (expired or server restarted). Please upload it again";
      } else if (e.status === 422) {
        externalShells.value[url] = "The link does not point to a valid Asset Administration Shell";
      } else if (e.status === 404) {
        externalShells.value[url] = "The link does not points to a page which could not be found (404)";
      } else {
        console.error(e);
        externalShells.value[url] = "The asset could not be loaded"
      }
    })
  }
  for (const removeUrl of removeUrls) {
    delete externalShells.value[removeUrl];
  }
}, {
  immediate: true
})

// IDs der heruntergeladenen Shells, damit die Suche innerhalb der Schalen auch sie durchsucht
watch(externalShells, (shells) => {
  externalShellIds.value = Object.values(shells)
    .filter(Array.isArray)
    .flat()
    .map((shell) => shell.id)
}, { deep: true })

// Views that are only offered after a notice on small screens
const desktopOnlyRoutes = ['visualization.dual', 'datasheet', 'visualization.multi'];

// Right hand help bar content
const helpBarContent = ref<Component>();
provide(helpBarKey, helpBarContent);
// $router.currentRoute.value.matched[0].props.default.test
</script>

<template>
  <AppHeader />
  <HelpBar />
  <GlobalContextMenuComponent />
  <main class="grow flex flex-col">
    <!-- Analyses comparing many values side by side need a large screen; small screens get a notice first -->
    <DesktopOnlyNotice v-if="isMobile && !showDesktopViewsAnyway && desktopOnlyRoutes.includes(String($route.name))" />
    <RouterView v-else :key="JSON.stringify([$route.name, $route.params])" />
  </main>
  <!-- Auf der Startseite sitzt die Statusanzeige unter den Favoriten (auf kleinen Bildschirmen ohne Favoriten unten rechts) -->
  <div v-if="$route.name !== 'home' || isMobile" class="fixed bottom-3 right-3 z-40 bg-base-100 rounded-full shadow-md">
    <StatusIndicator small />
  </div>
  <ProblemPanel />
  <ConsentDialog />
</template>

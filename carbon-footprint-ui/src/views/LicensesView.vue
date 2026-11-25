<template>
  <div class="px-6 pb-8">
  <BreadcrumbsBar class="pt-2" />
  <div class="prose max-w-none mt-4">
    <h1>Third-party licenses</h1>
    <p>
      DPPviewer is open source software under the Apache License 2.0. It uses the libraries and data listed below.
      The lists are created automatically from the components actually delivered (user interface) and installed
      (API); the license texts follow at the end.
    </p>

    <h2>Data</h2>
    <p v-if="!api">{{ apiState }}</p>
    <table v-else>
      <thead><tr><th>Source</th><th>Publisher</th><th>Edition</th><th>License</th></tr></thead>
      <tbody>
        <tr v-for="source in api.dataSources" :key="source.title">
          <td><a v-if="source.url" :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a><template v-else>{{ source.title }}</template></td>
          <td>{{ source.publisher }}</td>
          <td>{{ source.edition }}</td>
          <td>{{ source.license }}</td>
        </tr>
        <tr>
          <td><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> (maps, address search)</td>
          <td>OpenStreetMap contributors</td>
          <td>current</td>
          <td>ODbL 1.0</td>
        </tr>
      </tbody>
    </table>

    <template v-for="section in sections" :key="section.title">
      <h2>{{ section.title }}</h2>
      <p v-if="!section.packages">{{ section.state }}</p>
      <table v-else>
        <thead><tr><th>Package</th><th>Version</th><th>License</th></tr></thead>
        <tbody>
          <tr v-for="entry in section.packages" :key="entry.name + entry.version">
            <td><a v-if="entry.url" :href="entry.url" target="_blank" rel="noopener noreferrer">{{ entry.name }}</a><template v-else>{{ entry.name }}</template></td>
            <td>{{ entry.version }}</td>
            <td>{{ entry.license }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <h2>License texts</h2>
    <template v-for="text in licenseTexts" :key="text.packages">
      <h3 class="text-base">{{ text.packages }}</h3>
      <pre class="whitespace-pre-wrap text-xs">{{ text.text }}</pre>
    </template>
  </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import apiConfig from '@/lib/apiConfig'
import BreadcrumbsBar from '@/components/BreadcrumbsBar.vue'

interface LicenseEntry { name: string, version: string, license: string, url?: string | null, texts: string[] }
interface DataSource { title: string, publisher: string, edition: string | number, license: string, url?: string | null }

const ui = ref<LicenseEntry[]>()
const uiState = ref('Loading …')
const api = ref<{ packages: LicenseEntry[], dataSources: DataSource[] }>()
const apiState = ref('Loading …')

const sections = computed(() => [
  { title: 'User interface', packages: ui.value, state: uiState.value },
  { title: 'API', packages: api.value?.packages, state: apiState.value }
])

// Identical texts (often shared by several packages of one project) are shown once
const licenseTexts = computed(() => {
  const byText = new Map<string, string[]>()
  for (const entry of [...(ui.value ?? []), ...(api.value?.packages ?? [])]) {
    for (const text of entry.texts) {
      const names = byText.get(text) ?? []
      const label = `${entry.name} ${entry.version}`
      if (!names.includes(label)) names.push(label)
      byText.set(text, names)
    }
  }
  return [...byText.entries()].map(([text, names]) => ({ text, packages: names.join(', ') }))
})

async function load<T>(url: URL | string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' })
  if (!response.ok) throw new Error(String(response.status))
  return (await response.json()) as T
}

onMounted(() => {
  load<{ packages: LicenseEntry[] }>(`${import.meta.env.BASE_URL}licenses.json`)
    .then((data) => (ui.value = data.packages))
    .catch(() => (uiState.value = 'The list is created when the user interface is built (npm run build).'))
  const base = new URL(apiConfig.assetAdministrationShellRepositoryUrl.replace(/\/*$/, '/'), window.location.href)
  load<{ packages: LicenseEntry[], dataSources: DataSource[] }>(new URL('../licenses', base))
    .then((data) => (api.value = data))
    .catch(() => (apiState.value = 'The API is not reachable.'))
})
</script>

<template>
  <table class="table table-sm">
    <thead>
      <tr><th>Document</th><th>Class</th><th>Version</th><th>Language</th><th>Date</th><th>Organization</th><th>Files</th></tr>
    </thead>
    <tbody>
      <tr v-for="(row, index) in rows" :key="index">
        <td>
          <div>{{ row.version.title || row.id || 'Untitled' }}</div>
          <div v-if="row.version.subtitle || row.version.description" class="text-base-content/70 text-sm">
            {{ row.version.subtitle || row.version.description }}
          </div>
        </td>
        <td>{{ row.classes }}</td>
        <td>{{ row.version.version }}</td>
        <td>{{ row.version.languages.join(', ') }}</td>
        <td class="whitespace-nowrap">{{ row.version.statusSetDate }}</td>
        <td>{{ row.version.organizationName }}</td>
        <td>
          <div v-for="(file, f) in row.files" :key="f">
            <a v-if="file.href" :href="file.href" target="_blank" rel="noopener noreferrer" class="link break-all">{{ file.name }}</a>
            <span v-else class="break-all">{{ file.name }}</span>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { type ApiDocumentation, fileUrl } from '@/lib/api/details'

const props = defineProps<{ documentation: ApiDocumentation[], aasId: string }>()

// One row per document version; the class is named as in the file (VDI 2770 classes such as "Operation")
const rows = computed(() => props.documentation.flatMap((submodel) =>
  submodel.documents.flatMap((document) => {
    const id = (document.ids.find((i) => i.isPrimary) ?? document.ids[0])?.id
    const classes = [...new Set(document.classifications.map((c) => c.className || c.classId).filter(Boolean))].join(', ')
    return document.versions.map((version) => ({
      id,
      classes,
      version,
      files: version.digitalFiles
        .filter((file) => file.path)
        .map((file) => ({ name: file.path!.split('/').pop() || file.path!, href: fileUrl(props.aasId, submodel.submodelId, file.path) }))
    }))
  })
))
</script>

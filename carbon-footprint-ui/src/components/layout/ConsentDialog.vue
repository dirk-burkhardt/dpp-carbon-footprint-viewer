<template>
  <!-- Opened with showModal so that it lies above the info dialog; Escape does not close it without a decision -->
  <dialog ref="dialog" class="modal" @cancel.prevent>
    <div class="modal-box max-w-2xl">
      <h2 class="text-lg font-bold mb-3">Privacy settings</h2>
      <p class="mb-3">
        This site stores your settings, favorites and added sources in the local storage of your browser. They never
        leave your browser and are required for these functions, so they are always active. Uploaded files are
        processed on this server and deleted automatically after a few hours.
      </p>
      <template v-if="externalServices.length">
        <p class="mb-2">
          With your consent, the following services of third parties are used. Your browser then sends its IP address
          and the requested map section or manufacturer address to these servers. Without consent, maps and
          transport distances based on addresses are not shown.
        </p>
        <table class="table table-sm mb-3">
          <tbody>
            <tr v-for="service in externalServices" :key="service.host">
              <td>{{ service.purpose }}</td>
              <td>{{ service.host }}</td>
            </tr>
          </tbody>
        </table>
      </template>
      <p class="mb-4">
        You can change your decision at any time in the info dialog.
        <template v-if="apiConfig.privacyUrl">
          Details are given in the <a :href="apiConfig.privacyUrl" target="_blank" rel="noopener noreferrer" class="link">privacy policy</a>.
        </template>
        <template v-if="apiConfig.imprintUrl">
          <a :href="apiConfig.imprintUrl" target="_blank" rel="noopener noreferrer" class="link">Imprint</a>
        </template>
      </p>
      <div class="modal-action flex-wrap">
        <button class="btn" @click="saveConsent(false)">Only necessary</button>
        <button class="btn btn-primary" @click="saveConsent(true)">Accept all</button>
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import apiConfig from '@/lib/apiConfig'
import { onMounted, ref, watch } from 'vue'
import { consentDialogOpen, externalServices, saveConsent } from '@/lib/consent'

const dialog = ref<HTMLDialogElement>()

function sync(open: boolean) {
  if (!dialog.value) return
  if (open && !dialog.value.open) dialog.value.showModal()
  if (!open && dialog.value.open) dialog.value.close()
}

watch(consentDialogOpen, sync)
onMounted(() => sync(consentDialogOpen.value))
</script>

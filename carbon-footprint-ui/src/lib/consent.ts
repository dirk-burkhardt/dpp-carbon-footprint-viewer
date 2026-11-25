import { computed, ref } from 'vue'
import apiConfig from '@/lib/apiConfig'
import { storageRef } from '@/lib/storage'

/**
 * Consent for browser storage and third-party services (GDPR, ePrivacy/TDDDG).
 *
 * Raise CONSENT_VERSION whenever the dialog text changes in substance (new storage purpose, new third-party
 * service), so that every visitor is asked again. tools/check_privacy.py compares the code with
 * privacy-inventory.json and reports anything the dialog does not cover yet.
 */
export const CONSENT_VERSION = 1

interface StoredConsent {
  version: number
  externalServices: boolean
  at: string
}

// The development environment runs without the dialog
const DEVELOPMENT_HOSTS = ['localhost', '127.0.0.1', '[::1]', '::1']
export const isDevelopmentHost =
  DEVELOPMENT_HOSTS.includes(window.location.hostname) || window.location.hostname.endsWith('.localhost')

const stored = storageRef<StoredConsent | null>('consent', null)
const dialogRequested = ref(false)

const current = computed(() => (stored.value?.version === CONSENT_VERSION ? stored.value : null))

export const consentDialogOpen = computed(() => dialogRequested.value || (!isDevelopmentHost && !current.value))

/** Map tiles and address search may be requested from third-party servers. */
export const externalServicesAllowed = computed(() => isDevelopmentHost || current.value?.externalServices === true)

export function saveConsent(externalServices: boolean) {
  stored.value = { version: CONSENT_VERSION, externalServices, at: new Date().toISOString() }
  dialogRequested.value = false
}

export function openConsentDialog() {
  dialogRequested.value = true
}

export function hostOf(url: string) {
  try {
    return new URL(url.replace(/\{[a-z]\}/g, 'a')).host
  } catch {
    return url
  }
}

/** Third-party servers named in the dialog; they follow the configuration. */
export const externalServices = computed(() => {
  const services: { purpose: string, host: string }[] = []
  if (apiConfig.mapTileUrl) {
    services.push({ purpose: 'Map tiles for manufacturer addresses', host: hostOf(apiConfig.mapTileUrl) })
  }
  if (apiConfig.geocodingUrl) {
    services.push({ purpose: 'Address search (geocoding) for maps and transport estimates', host: hostOf(apiConfig.geocodingUrl) })
  }
  return services
})

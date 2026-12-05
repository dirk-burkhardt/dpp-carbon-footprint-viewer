/**
 * Supported submodels of a shell besides the carbon footprint, each with its own tab in the navigation: the
 * templates evaluated by the DPPviewer API (Technical Data, Handover Documentation, Maintenance Instructions,
 * Hierarchical Structures) and those shown as they are in the file (Digital Nameplate, Contact Information).
 */
import apiConfig from '@/lib/apiConfig'
import { encodeId } from '@/lib/encoding'
import lang from '@/lib/i18n'

type Maybe<T> = T | null | undefined

export type ApiTemplateInfo = {
  submodelId: Maybe<string>
  idShort: Maybe<string>
  semanticId: Maybe<string>
  family: Maybe<string>
  name: Maybe<string>
  idta: Maybe<string>
  version: Maybe<string>
  parsing: 'full' | 'detect' | 'none'
  isTemplate: boolean
}

export type ApiFileRef = { path: Maybe<string>, contentType: Maybe<string> }
export type ApiClassification = { system: Maybe<string>, version: Maybe<string>, classId: Maybe<string>, className: Maybe<string> }

export type ApiTechnicalProperty = {
  path: string[]
  idShort: Maybe<string>
  semanticId?: Maybe<string>
  name: Maybe<string>
  modelType: string
  value: Maybe<string>
  min: Maybe<string>
  max: Maybe<string>
  unit: Maybe<string>
}

export type ApiTechnicalData = {
  templateVersion: Maybe<string>
  submodelId: Maybe<string>
  manufacturerName: Maybe<string>
  productDesignation: Maybe<string>
  articleNumber: Maybe<string>
  orderCode: Maybe<string>
  classifications: ApiClassification[]
  areas: { name: Maybe<string>, properties: ApiTechnicalProperty[] }[]
  specificDescriptions: { name: Maybe<string>, properties: ApiTechnicalProperty[] }[]
  textStatement: Maybe<string>
  validDate: Maybe<string>
}

export type ApiDocumentVersion = {
  languages: string[]
  version: Maybe<string>
  title: Maybe<string>
  subtitle: Maybe<string>
  description: Maybe<string>
  statusSetDate: Maybe<string>
  statusValue: Maybe<string>
  organizationName: Maybe<string>
  digitalFiles: ApiFileRef[]
}

export type ApiDocumentation = {
  templateVersion: Maybe<string>
  submodelId: Maybe<string>
  documents: {
    idShortPath: Maybe<string>
    ids: { domainId: Maybe<string>, id: Maybe<string>, isPrimary: Maybe<boolean> }[]
    classifications: ApiClassification[]
    versions: ApiDocumentVersion[]
  }[]
}

export type ApiQuantity = { value: Maybe<number>, unit: Maybe<string> }
export type ApiItemUse = { reference: Maybe<string>, quantity: Maybe<number>, unit: Maybe<string> }
export type ApiMaintenanceItem = {
  id: Maybe<string>
  name: Maybe<string>
  description: Maybe<string>
  supplier: Maybe<string>
  orderCode: Maybe<string>
  link: Maybe<string>
}

export type ApiMaintenance = {
  templateVersion: Maybe<string>
  submodelId: Maybe<string>
  maintenanceFree: Maybe<boolean>
  intervals: {
    id: Maybe<string>
    name: Maybe<string>
    source: Maybe<string>
    interval: Maybe<ApiQuantity>
    relatedStandards: Maybe<string>
    safetyRegulations: Maybe<string>
    contactCompany: Maybe<string>
    technicians: Maybe<number>
    requiredQualification: Maybe<string>
    totalWorkingTime: Maybe<ApiQuantity>
    steps: {
      id: Maybe<string>
      name: Maybe<string>
      localization: Maybe<string>
      instruction: Maybe<string>
      tools: ApiItemUse[]
      consumables: ApiItemUse[]
      spareParts: ApiItemUse[]
      duration: Maybe<ApiQuantity>
    }[]
  }[]
  tools: ApiMaintenanceItem[]
  consumables: ApiMaintenanceItem[]
  spareParts: ApiMaintenanceItem[]
}

export type ApiNameplate = {
  manufacturerName: Maybe<string>
  productDesignation: Maybe<string>
  productFamily: Maybe<string>
  serialNumber: Maybe<string>
  yearOfConstruction: Maybe<string>
  countryOfOrigin: Maybe<string>
}

export type ApiDetails = {
  templates: ApiTemplateInfo[]
  nameplate: Maybe<ApiNameplate>
  technicalData: ApiTechnicalData[]
  documentation: ApiDocumentation[]
  maintenance: ApiMaintenance[]
}

export type ApiLangText = { language: Maybe<string>, text: Maybe<string> }
export type ApiProductNode = {
  globalAssetId: string
  shellId: Maybe<string>
  idShort: Maybe<string>
  displayName: ApiLangText[]
  entityIdShort: Maybe<string>
  bulkCount: Maybe<number>
  nameplate: Maybe<{ manufacturerName: Maybe<string>, productDesignation: Maybe<string> }>
  carbonFootprint: Maybe<{ summary: { totalCo2eq: number } , footprints: unknown[] }>
  children: ApiProductNode[]
}
export type ApiProductTree = { root: ApiProductNode, archeType: Maybe<string>, nodeCount: number }

function productsUrl(aasIdentifier: string, path: string) {
  return `${apiConfig.assetAdministrationShellRepositoryUrl.replace(/\/+$/, '')}/products/${encodeId(aasIdentifier)}/${path}`
}

const cache = new Map<string, Promise<unknown>>()

/** GET with cache per URL; null if the API does not offer the endpoint (other AAS servers) or fails */
function cachedJson<T>(url: string): Promise<T | null> {
  let result = cache.get(url) as Promise<T | null> | undefined
  if (!result) {
    result = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<T>) : null))
      .catch(() => null)
    cache.set(url, result)
  }
  return result
}

export const fetchTemplates = (aasIdentifier: string) => cachedJson<ApiTemplateInfo[]>(productsUrl(aasIdentifier, 'templates'))
export const fetchDetails = (aasIdentifier: string) => cachedJson<ApiDetails>(productsUrl(aasIdentifier, 'details'))
export const fetchProductTree = (aasIdentifier: string) => cachedJson<ApiProductTree>(productsUrl(aasIdentifier, 'tree'))

export function fetchRawSubmodel(aasIdentifier: string, submodelId: string) {
  const base = apiConfig.assetAdministrationShellRepositoryUrl.replace(/\/+$/, '')
  return cachedJson<{ idShort?: string, submodelElements?: RawElement[] }>(
    `${base}/shells/${encodeId(aasIdentifier)}/submodels/${encodeId(submodelId)}`
  )
}

/** Link to a file a submodel refers to: external addresses directly, files of the package through the API */
export function fileUrl(aasIdentifier: string, submodelId: Maybe<string>, path: Maybe<string>): string | undefined {
  if (!path) return undefined
  if (/^https?:\/\//i.test(path)) return path
  if (!submodelId) return undefined
  return `${productsUrl(aasIdentifier, `files/${encodeId(submodelId)}`)}?${new URLSearchParams({ path })}`
}

// The API leaves out modelType (format expected by the UI); the kind of an element follows from its fields
export type RawElement = {
  modelType?: string
  idShort?: string
  displayName?: { language: string, text: string }[]
  value?: unknown
  valueType?: string
  min?: string
  max?: string
  contentType?: string
  statements?: RawElement[]
  globalAssetId?: string
  first?: { keys?: { value: string }[] }
  second?: { keys?: { value: string }[] }
  annotations?: RawElement[]
  inputVariables?: unknown[]
  semanticId?: { keys?: { value: string }[] } | null
}

export type RawKind = 'property' | 'multiLanguage' | 'range' | 'file' | 'reference' | 'relationship' | 'container' | 'entity' | 'other'

function isLangString(item: unknown) {
  return !!item && typeof item === 'object' && 'language' in item && 'text' in item
}

export function rawKind(element: RawElement): RawKind {
  if (element.modelType) {
    const known: Record<string, RawKind> = {
      Property: 'property', MultiLanguageProperty: 'multiLanguage', Range: 'range', File: 'file', Blob: 'file',
      ReferenceElement: 'reference', RelationshipElement: 'relationship', AnnotatedRelationshipElement: 'relationship',
      SubmodelElementCollection: 'container', SubmodelElementList: 'container', Entity: 'entity',
    }
    return known[element.modelType] ?? 'other'
  }
  if ('statements' in element) return 'entity'
  if ('first' in element && 'second' in element) return 'relationship'
  if ('inputVariables' in element) return 'other'
  if ('min' in element || 'max' in element) return 'range'
  if ('contentType' in element) return 'file'
  const value = element.value
  if (Array.isArray(value)) return value.length && value.every(isLangString) ? 'multiLanguage' : 'container'
  if (value && typeof value === 'object') return 'reference'
  if ('valueType' in element) return 'property'
  return 'other'
}

/** Whether any element (also within collections) holds a value; empty template copies are skipped */
export function hasRawValues(elements: RawElement[] | null | undefined): boolean {
  return (elements ?? []).some((element) => {
    switch (rawKind(element)) {
      case 'container': return hasRawValues(element.value as RawElement[])
      case 'entity': return hasRawValues(element.statements) || !!element.globalAssetId
      case 'range': return !!(element.min || element.max)
      case 'multiLanguage': return (element.value as { text: string }[]).some((s) => s.text)
      case 'reference': return !!(element.value as { keys?: unknown[] }).keys?.length
      case 'relationship': return !!(element.first?.keys?.length || element.second?.keys?.length)
      case 'other': return false
      default: return element.value !== null && element.value !== undefined && element.value !== ''
    }
  })
}

// Families with own visualizations elsewhere (carbon footprint) and those evaluated by the API
const SHOWN_ELSEWHERE = new Set(['carbon-footprint', 'battery-carbon-footprint'])
const EVALUATED: Record<string, { key: string, label: string, order: number }> = {
  'technical-data': { key: 'technical-data', label: 'Technical Data', order: 2 },
  'hierarchical-structures': { key: 'bill-of-materials', label: 'Bill of Materials', order: 3 },
  'handover-documentation': { key: 'documentation', label: 'Documentation', order: 4 },
  'maintenance-instructions': { key: 'maintenance', label: 'Maintenance', order: 5 },
}
const RAW_LABELS: Record<string, { label: string, order: number }> = {
  'nameplate': { label: 'Nameplate', order: 1 },
  'battery-nameplate': { label: 'Battery Nameplate', order: 1 },
  'contact-information': { label: 'Contact Information', order: 6 },
}

export type OtherSection = {
  key: string
  label: string
  /** evaluated by the API, otherwise the raw submodel is shown */
  kind: 'technical-data' | 'bill-of-materials' | 'documentation' | 'maintenance' | 'raw' | 'unsupported'
  submodelId?: string
}

/** Submodels of the shell that the DPPviewer does not support (yet), for the tab "Others" */
export function unsupportedSubmodels(templates: ApiTemplateInfo[] | null | undefined) {
  return (templates ?? []).filter((t) => !t.isTemplate && (!t.family || t.parsing !== 'full'))
}

function technicalDataHasValues(data: ApiTechnicalData) {
  return !!(data.manufacturerName || data.productDesignation || data.articleNumber || data.orderCode)
    || [...data.areas, ...data.specificDescriptions].some((area) => area.properties.some((p) => p.value || p.min || p.max))
}

const available = new Map<string, Promise<OtherSection[]>>()

/**
 * Tabs for the navigation: supported submodels that actually hold data, plus "Others" if the shell contains
 * submodels the DPPviewer does not support. Cached per shell.
 */
export function availableSections(aasIdentifier: string): Promise<OtherSection[]> {
  let result = available.get(aasIdentifier)
  if (!result) {
    result = (async () => {
      const templates = await fetchTemplates(aasIdentifier)
      const candidates = otherSections(templates)
      const needsDetails = candidates.some((s) => ['technical-data', 'documentation', 'maintenance'].includes(s.kind))
      const [details, tree] = await Promise.all([
        needsDetails ? fetchDetails(aasIdentifier) : Promise.resolve(null),
        candidates.some((s) => s.kind === 'bill-of-materials') ? fetchProductTree(aasIdentifier) : Promise.resolve(null),
      ])
      const checks = await Promise.all(candidates.map(async (section) => {
        switch (section.kind) {
          case 'technical-data': return !!details?.technicalData.some(technicalDataHasValues)
          case 'documentation': return !!details?.documentation.some((d) => d.documents.length)
          case 'maintenance': return !!details?.maintenance.some((m) =>
            m.maintenanceFree !== null && m.maintenanceFree !== undefined
            || m.intervals.length || m.tools.length || m.consumables.length || m.spareParts.length)
          case 'bill-of-materials': return !!tree?.root.children.length
          case 'raw': return hasRawValues((await fetchRawSubmodel(aasIdentifier, section.submodelId!))?.submodelElements)
          default: return true
        }
      }))
      const sections = candidates.filter((_, i) => checks[i])
      if (unsupportedSubmodels(templates).length) {
        sections.push({ key: 'others', label: 'Others', kind: 'unsupported' })
      }
      return sections
    })()
    available.set(aasIdentifier, result)
  }
  return result
}

/** Tabs of the navigation: one per kind of evaluated submodel and per shown submodel; empty templates skipped */
export function otherSections(templates: ApiTemplateInfo[] | null | undefined): OtherSection[] {
  const sections: (OtherSection & { order: number })[] = []
  const seen = new Set<string>()
  for (const template of templates ?? []) {
    const family = template.family ?? ''
    if (template.isTemplate || SHOWN_ELSEWHERE.has(family)) continue
    const evaluated = EVALUATED[family]
    if (evaluated) {
      if (!seen.has(evaluated.key)) {
        seen.add(evaluated.key)
        sections.push({ ...evaluated, kind: evaluated.key as OtherSection['kind'] })
      }
      continue
    }
    const known = RAW_LABELS[family]
    // Only supported templates get a tab
    if (!template.submodelId || !known) continue
    const label = known.label
    let key = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    for (let i = 2; seen.has(key); i++) key = `${key.replace(/-\d+$/, '')}-${i}`
    seen.add(key)
    sections.push({ key, label, kind: 'raw', submodelId: template.submodelId, order: known.order })
  }
  return sections.sort((a, b) => a.order - b.order).map(({ order: _order, ...section }) => section)
}

/** Readable label from an idShort: "URIOfTheProduct" → "URI of the product", "Piston_diameter" → "Piston diameter" */
export function humanize(idShort: string): string {
  const words = idShort
    .replace(/_+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
  return words.map((word, i) => (i > 0 && /^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : word)).join(' ')
}

export type FoundAddress = {
  label: string
  text: string
  query: { street?: string, houseNumber?: string, city?: string, postalCode?: string, state?: string, country?: string, countryCode?: string }
  position?: [number, number]
}

const ADDRESS_FIELDS: Record<string, keyof FoundAddress['query'] | 'latitude' | 'longitude'> = {
  street: 'street', housenumber: 'houseNumber', zipcode: 'postalCode', zip: 'postalCode', postalcode: 'postalCode',
  postcode: 'postalCode', citytown: 'city', city: 'city', town: 'city', statecounty: 'state', state: 'state',
  nationalcode: 'countryCode', countrycode: 'countryCode', country: 'country', latitude: 'latitude', longitude: 'longitude',
}

function scalar(element: RawElement): string | undefined {
  const kind = rawKind(element)
  if (kind === 'multiLanguage') {
    const strings = (element.value as { language: string, text: string }[]).filter((s) => s.text)
    return strings.length ? (strings.find((s) => s.language?.toLowerCase().startsWith('en')) ?? strings[0]!).text.trim() : undefined
  }
  if (kind === 'property') return element.value === null || element.value === undefined ? undefined : String(element.value).trim() || undefined
  return undefined
}

/**
 * Addresses in a submodel (Digital Nameplate, Contact Information): every collection with a city, postal code or
 * coordinates among its direct elements. The label is the path of the collection, e.g. "Contact information ›
 * Address".
 */
export function findAddresses(elements: RawElement[] | null | undefined, path: string[] = []): FoundAddress[] {
  const result: FoundAddress[] = []
  const query: FoundAddress['query'] = {}
  let latitude: number | undefined
  let longitude: number | undefined
  for (const element of elements ?? []) {
    const kind = rawKind(element)
    if (kind === 'container' || kind === 'entity') {
      const children = (kind === 'entity' ? element.statements : element.value) as RawElement[]
      result.push(...findAddresses(children, [...path, lang(element.displayName) || humanize(element.idShort ?? '')]))
      continue
    }
    const field = ADDRESS_FIELDS[(element.idShort ?? '').toLowerCase()]
    const value = scalar(element)
    if (!field || !value) continue
    if (field === 'latitude') latitude = Number(value.replace(',', '.'))
    else if (field === 'longitude') longitude = Number(value.replace(',', '.'))
    else query[field] = value
  }
  const position: [number, number] | undefined =
    latitude !== undefined && longitude !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude)
    && (latitude !== 0 || longitude !== 0) ? [latitude, longitude] : undefined
  if (query.city || query.postalCode || position) {
    const text = [
      [query.street, query.houseNumber].filter(Boolean).join(' '),
      [query.postalCode, query.city].filter(Boolean).join(' '),
      query.state, query.country ?? query.countryCode?.toUpperCase(),
    ].filter(Boolean).join(', ')
    result.unshift({ label: path.join(' › ') || 'Address', text, query, position })
  }
  return result
}

// --------------------------------------------------------------------------------------------------------------
// Comparison of several shells (data sheet)
// --------------------------------------------------------------------------------------------------------------

/** Name of a technical property; names that are only idShorts ("Piston_diameter") are made readable */
export function propertyName(property: ApiTechnicalProperty) {
  const name = property.name || property.idShort || ''
  return /[_]|^[A-Za-z]+[a-z][A-Z]/.test(name) ? humanize(name) : name
}

export type ComparableValue = { label: string, value: string }
/** Comparable values of one shell per section; the key is the semantic ID where given, so that different
 *  template versions (e.g. nameplate 1.0 and 2.0) end up in the same row */
export type ComparableData = Record<string, Map<string, ComparableValue>>

function semanticKey(reference: RawElement['semanticId']) {
  const keys = reference?.keys
  return keys?.length ? keys[keys.length - 1]!.value : undefined
}

function rawLeaves(elements: RawElement[] | null | undefined, path: string[], keyPath: string[], into: Map<string, ComparableValue>) {
  ;(elements ?? []).forEach((element, index) => {
    const name = lang(element.displayName) || humanize(element.idShort ?? '') || String(index + 1)
    const kind = rawKind(element)
    if (kind === 'container' || kind === 'entity') {
      const children = (kind === 'entity' ? element.statements : element.value) as RawElement[]
      rawLeaves(children, [...path, name], [...keyPath, element.idShort ?? String(index)], into)
      return
    }
    let value: string | undefined
    if (kind === 'property' || kind === 'multiLanguage') value = scalar(element)
    else if (kind === 'range' && (element.min || element.max)) value = `${element.min ?? ''} – ${element.max ?? ''}`
    else if (kind === 'file' && typeof element.value === 'string' && element.value) value = element.value.split('/').pop()
    if (!value) return
    // Within lists and collections the semantic ID is not unique (e.g. several phone numbers), the path is
    const semantic = semanticKey(element.semanticId)
    const key = semantic && !keyPath.length ? semantic : [...keyPath, semantic ?? element.idShort ?? String(index)].join('/')
    if (!into.has(key)) into.set(key, { label: [...path, name].join(' › '), value })
  })
}

/** Nameplate, technical data and documentation of a shell as comparable values */
export async function comparableData(aasIdentifier: string): Promise<ComparableData> {
  const [templates, details] = await Promise.all([fetchTemplates(aasIdentifier), fetchDetails(aasIdentifier)])
  const result: ComparableData = {}
  const nameplate = new Map<string, ComparableValue>()
  for (const template of (templates ?? []).filter((t) => !t.isTemplate && ['nameplate', 'battery-nameplate'].includes(t.family ?? '') && t.submodelId)) {
    rawLeaves((await fetchRawSubmodel(aasIdentifier, template.submodelId!))?.submodelElements, [], [], nameplate)
  }
  result['Nameplate'] = nameplate
  const technical = new Map<string, ComparableValue>()
  for (const data of details?.technicalData ?? []) {
    for (const area of [...data.areas, ...data.specificDescriptions]) {
      for (const property of area.properties) {
        const value = property.value || (property.min || property.max ? `${property.min ?? ''} – ${property.max ?? ''}` : '')
        if (!value) continue
        const name = propertyName(property)
        const key = property.semanticId || [...property.path, property.idShort].join('/')
        if (!technical.has(key)) {
          technical.set(key, { label: [...property.path.map(humanize), name].join(' › '), value: property.unit ? `${value} ${property.unit}` : value })
        }
      }
    }
    for (const c of data.classifications) {
      const key = `classification/${c.system ?? ''}`
      if (!technical.has(key) && (c.classId || c.className)) {
        technical.set(key, { label: `Classification ${c.system ?? ''}`.trim(), value: [c.classId, c.className].filter(Boolean).join(' ') })
      }
    }
  }
  result['Technical Data'] = technical
  const documents = (details?.documentation ?? []).flatMap((d) => d.documents)
  const documentation = new Map<string, ComparableValue>()
  if (documents.length) {
    documentation.set('count', { label: 'Number of documents', value: String(documents.length) })
    const classes = new Map<string, number>()
    for (const document of documents) {
      for (const name of new Set(document.classifications.map((c) => c.className || c.classId).filter(Boolean) as string[])) {
        classes.set(name, (classes.get(name) ?? 0) + 1)
      }
    }
    for (const [name, count] of classes) documentation.set(`class/${name}`, { label: `Documents: ${name}`, value: String(count) })
  }
  result['Documentation'] = documentation
  return result
}

export type ComparisonSection = { title: string, rows: { key: string, label: string, values: (string | undefined)[] }[] }

/** Rows that at least minShells of the compared shells have a value for, in the order they first appear */
export function comparisonSections(perShell: ComparableData[], minShells: number): ComparisonSection[] {
  const titles = [...new Set(perShell.flatMap((d) => Object.keys(d)))]
  return titles.map((title) => {
    const keys = [...new Set(perShell.flatMap((d) => [...(d[title]?.keys() ?? [])]))]
    const rows = keys.map((key) => {
      const entries = perShell.map((d) => d[title]?.get(key))
      return { key, label: entries.find(Boolean)!.label, values: entries.map((e) => e?.value) }
    }).filter((row) => row.values.filter((v) => v !== undefined).length >= minShells)
    return { title, rows }
  }).filter((section) => section.rows.length)
}

/** Essential data of a product for the overviews: nameplate first, technical data adds what it does not state */
export function keyDataRows(details: ApiDetails | null | undefined, assetKind?: string | null): [string, string][] {
  const nameplate = details?.nameplate
  const technical = details?.technicalData[0]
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
    ['Kind', assetKind],
  ]
  return rows.filter((row): row is [string, string] => !!row[1])
}

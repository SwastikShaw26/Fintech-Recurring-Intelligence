export const APP_ROUTE_IDS = [
  'landing',
  'overview',
  'recurring',
  'transactions',
  'forecast',
  'review',
  'import',
  'ask',
  'evaluation',
] as const

export type AppRouteId = (typeof APP_ROUTE_IDS)[number]

export type WorkspaceRouteId = Exclude<AppRouteId, 'landing'>

export type DataMode = 'synthetic' | 'local' | 'hosted'

export type NavGroupId = 'workspace' | 'tools' | 'transparency'

export interface RouteMeta {
  readonly id: AppRouteId
  readonly hash: string
  readonly pageLabel: string
  readonly navLabel: string
  readonly group: NavGroupId | null
}

export const ROUTE_META: Readonly<Record<AppRouteId, RouteMeta>> = {
  landing: {
    id: 'landing',
    hash: '#/',
    pageLabel: 'Home',
    navLabel: 'Home',
    group: null,
  },
  overview: {
    id: 'overview',
    hash: '#/app/overview',
    pageLabel: 'Overview',
    navLabel: 'Overview',
    group: 'workspace',
  },
  recurring: {
    id: 'recurring',
    hash: '#/app/recurring',
    pageLabel: 'Recurring payments',
    navLabel: 'Recurring payments',
    group: 'workspace',
  },
  transactions: {
    id: 'transactions',
    hash: '#/app/transactions',
    pageLabel: 'Transactions',
    navLabel: 'Transactions',
    group: 'workspace',
  },
  forecast: {
    id: 'forecast',
    hash: '#/app/forecast',
    pageLabel: 'Forecast',
    navLabel: 'Forecast',
    group: 'workspace',
  },
  review: {
    id: 'review',
    hash: '#/app/review',
    pageLabel: 'Review',
    navLabel: 'Review',
    group: 'workspace',
  },
  import: {
    id: 'import',
    hash: '#/app/import',
    pageLabel: 'Import statement',
    navLabel: 'Import statement',
    group: 'tools',
  },
  ask: {
    id: 'ask',
    hash: '#/app/ask',
    pageLabel: 'Ask FinSight',
    navLabel: 'Ask FinSight',
    group: 'tools',
  },
  evaluation: {
    id: 'evaluation',
    hash: '#/app/evaluation',
    pageLabel: 'Evaluation & Audit',
    navLabel: 'Evaluation & audit',
    group: 'transparency',
  },
} as const

export const NAV_GROUP_LABELS: Readonly<Record<NavGroupId, string>> = {
  workspace: 'Workspace',
  tools: 'Tools',
  transparency: 'Transparency',
} as const

export const NAV_GROUP_ORDER: readonly NavGroupId[] = ['workspace', 'tools', 'transparency'] as const

const WORKSPACE_SLUG_MAP: Readonly<Record<string, WorkspaceRouteId>> = {
  overview: 'overview',
  recurring: 'recurring',
  transactions: 'transactions',
  forecast: 'forecast',
  review: 'review',
  import: 'import',
  ask: 'ask',
  evaluation: 'evaluation',
}

const PAGE_LABEL_TO_ROUTE: Readonly<Record<string, AppRouteId>> = {
  Home: 'landing',
  Overview: 'overview',
  'Recurring payments': 'recurring',
  Transactions: 'transactions',
  Forecast: 'forecast',
  Review: 'review',
  'Import statement': 'import',
  'Ask FinSight': 'ask',
  'Evaluation & Audit': 'evaluation',
  'Evaluation & audit': 'evaluation',
}

export type ParsedHash =
  | { readonly kind: 'anchor' }
  | { readonly kind: 'route'; readonly route: AppRouteId; readonly normalized?: boolean }

export function hashForRoute(route: AppRouteId): string {
  return ROUTE_META[route].hash
}

export function routeToPageLabel(route: AppRouteId): string {
  return ROUTE_META[route].pageLabel
}

export function routeToNavLabel(route: AppRouteId): string {
  return ROUTE_META[route].navLabel
}

export function routeToGroupLabel(route: AppRouteId): string {
  const group = ROUTE_META[route].group
  return group ? NAV_GROUP_LABELS[group] : 'Home'
}

export function pageLabelToRoute(label: string): AppRouteId {
  return PAGE_LABEL_TO_ROUTE[label] ?? 'overview'
}

export function resolveRouteForDemoMode(route: AppRouteId, demoMode: boolean): AppRouteId {
  if (demoMode && route === 'import') return 'overview'
  return route
}

export function parseAppHash(hash: string, demoMode = false): ParsedHash {
  const raw = hash.trim()
  if (raw === '' || raw === '#' || raw === '#/') {
    return { kind: 'route', route: 'landing' }
  }

  // Fragment anchor guard: keep #main-content, #how-it-works, etc. working natively.
  if (!raw.startsWith('#/')) {
    return { kind: 'anchor' }
  }

  const pathPart = raw.slice(2).split('?')[0].replace(/\/+$/, '').toLowerCase()
  if (pathPart === '') {
    return { kind: 'route', route: 'landing' }
  }

  if (pathPart === 'app') {
    return { kind: 'route', route: 'overview' }
  }

  if (pathPart.startsWith('app/')) {
    const slug = pathPart.slice(4)
    const matched = WORKSPACE_SLUG_MAP[slug]
    if (matched) {
      const resolved = resolveRouteForDemoMode(matched, demoMode)
      return resolved === matched
        ? { kind: 'route', route: resolved }
        : { kind: 'route', route: resolved, normalized: true }
    }
  }

  return { kind: 'route', route: 'overview', normalized: true }
}

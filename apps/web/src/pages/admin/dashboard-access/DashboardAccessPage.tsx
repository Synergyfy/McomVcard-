import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import {
  DASHBOARD_AUDIENCES,
  DASHBOARD_CATALOGS,
  DASHBOARD_CATALOG_VERSION,
  cloneStatesBySurface,
  flattenCatalogPages,
  getDashboardCatalog,
  getEntityEnabled,
  getPageLabel,
  getSectionLabel,
  resolveEffectiveDecision,
  sectionContainsCore,
  validateAccessChanges,
  type AccessChange,
  type DashboardAccessStateMap,
  type DashboardAudience,
  type DashboardPageDefinition,
  type DashboardSectionDefinition,
  type DashboardStatesBySurface,
  type NormalizedAccessChange,
} from '@mcom/dashboard-access-catalog'
import {
  extractApiError,
  fetchAdminDashboardAccess,
  fetchDashboardAccessAudit,
  mintAdminDashboardAccessPreviewToken,
  previewAdminDashboardAccess,
  saveAdminDashboardAccess,
  type AdminDashboardAccessSnapshot,
  type DashboardAccessAuditPage,
  type DashboardAccessPreviewResult,
} from '../../../services/dashboardAccess'
import { getPreviewRouteUrl } from '../../../services/accountManager'

type AsyncState = 'idle' | 'loading' | 'ready' | 'error'
type PreviewViewport = 'desktop' | 'mobile'

function normalizeStates(states: DashboardStatesBySurface): DashboardStatesBySurface {
  const result: DashboardStatesBySurface = {
    business: { sections: {}, pages: {} },
    customer: { sections: {}, pages: {} },
  }
  for (const surface of DASHBOARD_AUDIENCES) {
    const catalog = getDashboardCatalog(surface)
    for (const section of catalog.sections) {
      result[surface].sections[section.key] = getEntityEnabled(states?.[surface], 'section', section.key)
    }
    for (const entry of flattenCatalogPages(catalog)) {
      result[surface].pages[entry.page.key] = getEntityEnabled(states?.[surface], 'page', entry.page.key)
    }
  }
  return result
}

function buildChanges(
  baseline: DashboardStatesBySurface,
  draft: DashboardStatesBySurface,
): AccessChange[] {
  const changes: AccessChange[] = []
  for (const surface of DASHBOARD_AUDIENCES) {
    const catalog = getDashboardCatalog(surface)
    for (const section of catalog.sections) {
      const before = getEntityEnabled(baseline[surface], 'section', section.key)
      const after = draft[surface].sections[section.key] !== false
      if (before !== after) {
        changes.push({ surface, entityType: 'section', entityKey: section.key, enabled: after })
      }
    }
    for (const entry of flattenCatalogPages(catalog)) {
      const before = getEntityEnabled(baseline[surface], 'page', entry.page.key)
      const after = draft[surface].pages[entry.page.key] !== false
      if (before !== after) {
        changes.push({ surface, entityType: 'page', entityKey: entry.page.key, enabled: after })
      }
    }
  }
  return changes
}

function countSurfaceChanges(changes: AccessChange[], surface: DashboardAudience): number {
  return changes.filter((change) => change.surface === surface).length
}

function AccessSwitch({
  checked,
  onChange,
  disabled = false,
  locked = false,
  label,
  testId,
  describedBy,
}: {
  checked: boolean
  onChange: () => void
  disabled?: boolean
  locked?: boolean
  label: string
  testId: string
  describedBy?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled || locked}
      data-testid={testId}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
        checked ? 'bg-orange-500' : 'bg-gray-300 dark:bg-gray-600'
      } ${disabled || locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

function DirtyDot({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
      data-testid="dirty-marker"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Unsaved
    </span>
  )
}

function humanChange(change: NormalizedAccessChange): string {
  if (change.entityType === 'section') {
    return `${getSectionLabel(change.surface, change.entityKey)} section: ${
      change.enabled ? 'accessible' : 'blocked when opened'
    }`
  }
  return `${getPageLabel(change.surface, change.entityKey)}: ${
    change.enabled ? 'accessible' : 'blocked when opened'
  }`
}

function PageEditorNode({
  surface,
  page,
  draft,
  baseline,
  sectionOff,
  parentOff,
  onTogglePage,
}: {
  surface: DashboardAudience
  page: DashboardPageDefinition
  draft: DashboardStatesBySurface
  baseline: DashboardStatesBySurface
  sectionOff: boolean
  parentOff: boolean
  onTogglePage: (key: string) => void
}) {
  const inheritedOff = sectionOff || parentOff
  const ownSetting = draft[surface].pages[page.key] !== false
  const baselineSetting = getEntityEnabled(baseline[surface], 'page', page.key)
  const dirty = ownSetting !== baselineSetting
  const effective = resolveEffectiveDecision(surface, draft[surface], page.key)
  const blockedByParent = inheritedOff
  const helperId = `page-helper-${page.key}`

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        page.core
          ? 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60'
          : 'border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900'
      } ${inheritedOff && !page.core ? 'opacity-80' : ''}`}
      data-testid={`page-row-${page.key}`}
      data-dirty={dirty ? 'true' : 'false'}
      data-effective-allowed={effective?.allowed ? 'true' : 'false'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{page.label}</p>
            {page.core && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                Always on
              </span>
            )}
            <DirtyDot show={dirty} />
          </div>
          <p id={helperId} className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {page.core
              ? 'Core page — always accessible and cannot be disabled.'
              : blockedByParent
                ? 'Individual setting preserved. This page is blocked while its section or parent page is off; it stays visible in navigation.'
                : effective?.allowed
                  ? 'Accessible when opened.'
                  : 'Blocked when opened — stays visible in navigation and shows the "You can\'t access this page for now" screen.'}
          </p>
        </div>
        <AccessSwitch
          checked={page.core ? true : ownSetting}
          onChange={() => onTogglePage(page.key)}
          disabled={!page.core && inheritedOff}
          locked={Boolean(page.core)}
          label={`${page.label} access`}
          testId={`page-toggle-${page.key}`}
          describedBy={helperId}
        />
      </div>

      {page.children && page.children.length > 0 && (
        <div className="mt-2 ml-3 space-y-2 border-l border-gray-200 pl-3 dark:border-gray-700">
          {page.children.map((child) => (
            <PageEditorNode
              key={child.key}
              surface={surface}
              page={child}
              draft={draft}
              baseline={baseline}
              sectionOff={sectionOff}
              parentOff={parentOff || !ownSetting}
              onTogglePage={onTogglePage}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function SectionEditor({
  surface,
  section,
  draft,
  baseline,
  onToggleSection,
  onTogglePage,
}: {
  surface: DashboardAudience
  section: DashboardSectionDefinition
  draft: DashboardStatesBySurface
  baseline: DashboardStatesBySurface
  onToggleSection: (key: string) => void
  onTogglePage: (key: string) => void
}) {
  const core = sectionContainsCore(section)
  const ownSetting = draft[surface].sections[section.key] !== false
  const baselineSetting = getEntityEnabled(baseline[surface], 'section', section.key)
  const sectionDirty = ownSetting !== baselineSetting
  const effectiveOff = !core && !ownSetting
  const childDirty = flattenCatalogPages({ ...getDashboardCatalog(surface), sections: [section] }).some(
    (entry) => (draft[surface].pages[entry.page.key] !== false) !== getEntityEnabled(baseline[surface], 'page', entry.page.key),
  )
  const helperId = `section-helper-${section.key}`

  return (
    <section
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900"
      data-testid={`section-${section.key}`}
      data-dirty={sectionDirty || childDirty ? 'true' : 'false'}
      data-effective-off={effectiveOff ? 'true' : 'false'}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">{section.label}</h2>
            {core && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                Always on
              </span>
            )}
            <DirtyDot show={sectionDirty || childDirty} />
          </div>
          <p id={helperId} className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {core
              ? 'Contains always-on core pages, so the section switch is locked. Individual non-core pages can still be toggled.'
              : effectiveOff
                ? 'Section is off. Pages remain visible in navigation, show the "You can\'t access this page for now" screen when opened, and keep their individual switches for when the section is turned back on.'
                : 'Turning this section off blocks every page in it when opened. Pages stay visible in navigation and individual page switches are preserved.'}
          </p>
        </div>
        <AccessSwitch
          checked={core ? true : ownSetting}
          onChange={() => onToggleSection(section.key)}
          locked={core}
          label={`${section.label} section access`}
          testId={`section-toggle-${section.key}`}
          describedBy={helperId}
        />
      </div>

      <div className="mt-4 space-y-2">
        {section.pages.map((page) => (
          <PageEditorNode
            key={page.key}
            surface={surface}
            page={page}
            draft={draft}
            baseline={baseline}
            sectionOff={effectiveOff}
            parentOff={false}
            onTogglePage={onTogglePage}
          />
        ))}
      </div>
    </section>
  )
}

function ReviewModal({
  review,
  surfaceChanges,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  review: DashboardAccessPreviewResult
  surfaceChanges: AccessChange[]
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const [viewport] = useState<PreviewViewport>('desktop')
  const dialogRef = useRef<HTMLDivElement>(null)
  const grouped = useMemo(() => {
    return DASHBOARD_AUDIENCES.map((surface) => {
      const raw = review.rawChanges.filter((change) => change.surface === surface)
      const impact = review.impact[surface]
      return { surface, raw, impact }
    }).filter((group) => group.raw.length > 0 || group.impact.hasVisibleChange)
  }, [review])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previous?.focus?.()
    }
  }, [busy, onCancel])

  const totalHidden = review.impact.business.newlyHidden.length + review.impact.customer.newlyHidden.length
  const totalAvailable = review.impact.business.newlyAvailable.length + review.impact.customer.newlyAvailable.length

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" data-testid="review-modal-backdrop">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dashboard-access-review-heading"
        tabIndex={-1}
        data-testid="review-modal"
        data-viewport={viewport}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl outline-none dark:bg-gray-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="dashboard-access-review-heading" className="text-xl font-extrabold text-gray-900 dark:text-white">
              Review and confirm changes
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Review the server-validated impact before publishing version {review.version + 1}.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close review dialog"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-orange-100 bg-orange-50 p-3 dark:border-orange-500/20 dark:bg-orange-500/10">
            <p className="text-xs font-semibold uppercase tracking-wide text-orange-700 dark:text-orange-300">Newly inaccessible</p>
            <p className="mt-1 text-2xl font-extrabold text-orange-800 dark:text-orange-200" data-testid="review-newly-hidden-count">
              {totalHidden}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Newly restored</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800 dark:text-emerald-200" data-testid="review-newly-available-count">
              {totalAvailable}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {grouped.map((group) => (
            <div key={group.surface} className="rounded-xl border border-gray-200 p-3 dark:border-gray-700" data-testid={`review-group-${group.surface}`}>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                {DASHBOARD_CATALOGS[group.surface].label} audience
              </h3>
              <ul className="mt-2 space-y-1 text-sm text-gray-700 dark:text-gray-300">
                {group.raw.map((change) => (
                  <li key={`${change.entityType}:${change.entityKey}`} className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                        change.enabled
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300'
                      }`}
                    >
                      {change.enabled ? 'Accessible' : 'Blocked when opened'}
                    </span>
                    <span>{humanChange(change)}</span>
                  </li>
                ))}
              </ul>
              {group.impact.newlyHidden.length > 0 && (
                <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">
                  Newly inaccessible: {group.impact.newlyHidden.map((item) => item.pageLabel).join(', ')}
                </p>
              )}
              {group.impact.newlyAvailable.length > 0 && (
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                  Newly restored: {group.impact.newlyAvailable.map((item) => item.pageLabel).join(', ')}
                </p>
              )}
              {!group.impact.hasVisibleChange && (
                <p className="mt-2 rounded-lg bg-gray-50 p-2 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400" data-testid={`no-visible-change-${group.surface}`}>
                  No immediate visible change. The switch is saved, but user access stays the same because another section or parent page gate is already off.
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs leading-relaxed text-gray-600 dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-300">
          <p>
            <strong>Timing:</strong> Changes apply immediately to new API calls and to signed-in users on their next access refresh (background poll up to 30 seconds, focus/reconnect, or route change).
          </p>
          <p>
            <strong>Pages stay visible in navigation.</strong> Clicking a disabled entry or opening its URL shows the
            "You can't access this page for now" screen with <strong>Contact Account Manager</strong> and Back to Dashboard.
          </p>
          <p>
            <strong>Section switches</strong> preserve individual page switches and pages stay visible in navigation. Re-enabling a page remains subject to plan, role, ownership and capability restrictions.
          </p>
          <p>
            Anyone with unsaved work on a page that becomes inaccessible may lose that work. This action is audited.
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300" data-testid="review-error">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            data-testid="cancel-save-button"
            className="min-h-[44px] rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            data-testid="confirm-save-button"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 dark:shadow-none"
          >
            {busy ? 'Saving…' : `Confirm & Save (${surfaceChanges.length} change${surfaceChanges.length === 1 ? '' : 's'})`}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function DashboardAccessPage() {
  const [loadState, setLoadState] = useState<AsyncState>('loading')
  const [loadError, setLoadError] = useState('')
  const [baseline, setBaseline] = useState<AdminDashboardAccessSnapshot | null>(null)
  const [draft, setDraft] = useState<DashboardStatesBySurface | null>(null)
  const [activeSurface, setActiveSurface] = useState<DashboardAudience>('business')
  const [viewport, setViewport] = useState<PreviewViewport>('desktop')
  const [audit, setAudit] = useState<DashboardAccessAuditPage | null>(null)
  const [auditPage, setAuditPage] = useState(1)
  const [auditLoading, setAuditLoading] = useState(false)

  const didInitRef = useRef(false)
  const [previewToken, setPreviewToken] = useState<string | null>(null)
  const [previewReady, setPreviewReady] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const [reviewData, setReviewData] = useState<DashboardAccessPreviewResult | null>(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const [saveBusy, setSaveBusy] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [conflictMessage, setConflictMessage] = useState<string | null>(null)
  const [catalogMismatch, setCatalogMismatch] = useState(false)
  const [backgroundConflict, setBackgroundConflict] = useState<string | null>(null)

  const baselineRef = useRef<AdminDashboardAccessSnapshot | null>(null)
  const draftRef = useRef<DashboardStatesBySurface | null>(null)
  const activeSurfaceRef = useRef<DashboardAudience>('business')
  const viewportRef = useRef<PreviewViewport>('desktop')
  const previewReadyRef = useRef(false)

  useEffect(() => {
    baselineRef.current = baseline
  }, [baseline])
  useEffect(() => {
    draftRef.current = draft
  }, [draft])
  useEffect(() => {
    activeSurfaceRef.current = activeSurface
  }, [activeSurface])
  useEffect(() => {
    viewportRef.current = viewport
  }, [viewport])
  useEffect(() => {
    previewReadyRef.current = previewReady
  }, [previewReady])

  const changes = useMemo(() => {
    if (!baseline || !draft) return []
    return buildChanges(baseline.states, draft)
  }, [baseline, draft])
  const changesRef = useRef<AccessChange[]>([])
  useEffect(() => {
    changesRef.current = changes
  }, [changes])
  const isDirty = changes.length > 0

  const loadAudit = useCallback(async (page = auditPage) => {
    setAuditLoading(true)
    try {
      const result = await fetchDashboardAccessAudit(page, 10)
      setAudit(result)
    } catch {
      // keep previous panel; audit failures are non-blocking
    } finally {
      setAuditLoading(false)
    }
  }, [auditPage])

  const loadBaseline = useCallback(async (showLoading = true) => {
    if (showLoading) setLoadState('loading')
    setLoadError('')
    try {
      const snapshot = await fetchAdminDashboardAccess()
      setBaseline(snapshot)
      baselineRef.current = snapshot
      const normalized = normalizeStates(snapshot.states)
      setDraft(normalized)
      draftRef.current = normalized
      setLoadState('ready')
      setConflictMessage(null)
      setCatalogMismatch(false)
      setBackgroundConflict(null)
      return snapshot
    } catch (err: any) {
      const apiError = extractApiError(err)
      setLoadError(apiError.message || 'Could not load dashboard access settings')
      if (showLoading) setLoadState('error')
      return null
    }
  }, [])

  const mintPreviewToken = useCallback(async () => {
    setPreviewError(null)
    setPreviewReady(false)
    try {
      const minted = await mintAdminDashboardAccessPreviewToken(activeSurfaceRef.current)
      setPreviewToken(minted.token)
    } catch (err: any) {
      setPreviewError(extractApiError(err).message || 'Could not start preview')
    }
  }, [])

  useEffect(() => {
    if (didInitRef.current) return
    didInitRef.current = true
    let cancelled = false
    ;(async () => {
      if (cancelled) return
      await loadBaseline()
      await loadAudit(1)
      await mintPreviewToken()
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Refresh audit when page selection changes.
  useEffect(() => {
    if (loadState === 'ready') void loadAudit(auditPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditPage])

  // beforeunload unsaved-changes guard
  useEffect(() => {
    if (!isDirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  // Background version check: never silently overwrite a dirty draft.
  useEffect(() => {
    if (loadState !== 'ready') return
    const check = async () => {
      try {
        const remote = await fetchAdminDashboardAccess()
        const current = baselineRef.current
        if (!current || remote.version <= current.version) return
        if (changesRef.current.length > 0) {
          setBackgroundConflict(
            `Dashboard access settings were updated by another administrator (version ${remote.version}). Your unsaved draft is preserved.`,
          )
          return
        }
        setBaseline(remote)
        baselineRef.current = remote
        const normalized = normalizeStates(remote.states)
        setDraft(normalized)
        draftRef.current = normalized
        setBackgroundConflict(null)
        void loadAudit(auditPage)
      } catch {
        // ignore transient background check failures
      }
    }
    const timer = window.setInterval(() => void check(), 15_000)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadState, auditPage])

  const previewBaseUrl = useMemo(() => getPreviewRouteUrl(), [])
  const previewOrigin = useMemo(() => {
    try {
      return new URL(previewBaseUrl).origin
    } catch {
      return window.location.origin
    }
  }, [previewBaseUrl])
  const previewSrc = previewToken ? `${previewBaseUrl}#token=${encodeURIComponent(previewToken)}` : ''

  // Post validated draft state to the isolated preview iframe.
  const postDraftToPreview = useCallback(() => {
    const iframe = iframeRef.current
    const currentDraft = draftRef.current
    if (!iframe?.contentWindow || !currentDraft) return
    if (!previewReadyRef.current) return
    const surface = activeSurfaceRef.current
    const states: DashboardAccessStateMap = {
      sections: { ...currentDraft[surface].sections },
      pages: { ...currentDraft[surface].pages },
    }
    iframe.contentWindow.postMessage(
      {
        type: 'dashboard-access:preview',
        surface,
        states,
        viewport: viewportRef.current,
      },
      previewOrigin,
    )
  }, [previewOrigin])

  useEffect(() => {
    postDraftToPreview()
  }, [draft, activeSurface, viewport, previewReady, postDraftToPreview])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const iframe = iframeRef.current
      if (!iframe?.contentWindow) return
      if (event.source !== iframe.contentWindow) return
      if (event.origin !== previewOrigin) return
      const data = event.data
      if (!data || typeof data !== 'object' || data.type !== 'dashboard-access:preview-ready') return
      previewReadyRef.current = true
      setPreviewReady(true)
      postDraftToPreview()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [previewOrigin, postDraftToPreview])

  // Reset ready state whenever the iframe reloads with a new token/URL.
  useEffect(() => {
    previewReadyRef.current = false
    setPreviewReady(false)
  }, [previewToken])

  const toggleSection = (surface: DashboardAudience, key: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const next = cloneStatesBySurface(prev)
      next[surface].sections[key] = !(prev[surface].sections[key] !== false)
      return next
    })
  }

  const togglePage = (surface: DashboardAudience, key: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const next = cloneStatesBySurface(prev)
      next[surface].pages[key] = !(prev[surface].pages[key] !== false)
      return next
    })
  }

  const resetDraft = () => {
    if (!baseline) return
    const normalized = normalizeStates(baseline.states)
    setDraft(normalized)
    draftRef.current = normalized
    setSuccessMessage('')
    setSaveError(null)
  }

  const reloadLatestBaseline = async () => {
    const snapshot = await loadBaseline(false)
    if (snapshot) {
      setReviewData(null)
      setReviewError(null)
      setSaveError(null)
      setConflictMessage(null)
      setBackgroundConflict(null)
      setSuccessMessage(`Reloaded latest settings (version ${snapshot.version}). Review your draft before saving.`)
      void loadAudit(auditPage)
    }
  }

  const openReview = async () => {
    if (!baseline || changes.length === 0) return
    setSaveError(null)
    setSuccessMessage('')
    setReviewError(null)
    const validation = validateAccessChanges(changes)
    if (!validation.valid) {
      setReviewError(validation.errors[0].message)
      return
    }
    setReviewBusy(true)
    try {
      const result = await previewAdminDashboardAccess(changes)
      setReviewData(result)
    } catch (err: any) {
      const apiError = extractApiError(err)
      if (apiError.code === 'VERSION_CONFLICT' || apiError.code === 'CATALOG_VERSION_MISMATCH') {
        setSaveError(apiError.message || 'Settings changed. Reload the latest baseline and re-review.')
      } else {
        setReviewError(apiError.message || 'Could not preview these changes')
      }
    } finally {
      setReviewBusy(false)
    }
  }

  const confirmSave = async () => {
    if (!baseline || changes.length === 0) return
    setSaveBusy(true)
    setReviewError(null)
    try {
      const result = await saveAdminDashboardAccess({
        expectedVersion: baseline.version,
        catalogVersion: baseline.catalogVersion,
        changes,
      })
      const nextBaseline: AdminDashboardAccessSnapshot = {
        version: result.version,
        catalogVersion: result.catalogVersion,
        updatedAt: result.updatedAt,
        updatedBy: result.updatedBy,
        states: result.states,
      }
      setBaseline(nextBaseline)
      baselineRef.current = nextBaseline
      const normalized = normalizeStates(result.states)
      setDraft(normalized)
      draftRef.current = normalized
      setReviewData(null)
      setConflictMessage(null)
      setBackgroundConflict(null)
      setSuccessMessage(
        result.changed
          ? `Saved version ${result.version}. Changes are live and audited.`
          : `No changes were needed — version ${result.version} is unchanged.`,
      )
      void loadAudit(1)
      setAuditPage(1)
    } catch (err: any) {
      const apiError = extractApiError(err)
      if (apiError.code === 'VERSION_CONFLICT') {
        setReviewData(null)
        setConflictMessage(
          apiError.message ||
            `Another administrator saved version ${apiError.details?.currentVersion ?? 'newer'}. Your draft is preserved — reload the latest baseline and re-review.`,
        )
      } else if (apiError.code === 'CATALOG_VERSION_MISMATCH') {
        setReviewData(null)
        setCatalogMismatch(true)
        setConflictMessage(
          apiError.message || 'The navigation catalog changed. Reload the page before saving.',
        )
      } else {
        setReviewError(apiError.message || 'Could not save changes')
      }
    } finally {
      setSaveBusy(false)
    }
  }

  if (loadState === 'loading') {
    return (
      <div className="space-y-4" data-testid="dashboard-access-admin-loading">
        <Helmet><title>Dashboard Access - Admin</title></Helmet>
        <div className="h-9 w-64 animate-pulse rounded-lg bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
        <div className="h-28 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
        <div className="h-96 animate-pulse rounded-2xl bg-gray-200 motion-reduce:animate-none dark:bg-gray-800" />
      </div>
    )
  }

  if (loadState === 'error' || !baseline || !draft) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm dark:border-red-500/30 dark:bg-gray-900" data-testid="dashboard-access-admin-error">
        <Helmet><title>Dashboard Access - Admin</title></Helmet>
        <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">Couldn't load dashboard access</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{loadError || 'The server did not return access settings.'}</p>
        <button
          type="button"
          onClick={() => void loadBaseline()}
          className="mt-5 min-h-[44px] rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-600"
        >
          Retry
        </button>
      </div>
    )
  }

  const activeCatalog = getDashboardCatalog(activeSurface)
  const pendingCount = countSurfaceChanges(changes, activeSurface)
  const catalogMismatchDetected = baseline.catalogVersion !== DASHBOARD_CATALOG_VERSION

  return (
    <div className="space-y-6" data-testid="dashboard-access-admin-page">
      <Helmet><title>Dashboard Access - Admin</title></Helmet>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">Dashboard Access</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-600 dark:text-gray-400">
            Independently control which business and customer dashboard pages are accessible. Pages stay visible in
            navigation; disabling a page blocks opening it and returns a typed 403 for its page-owned APIs.
          </p>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400" data-testid="dashboard-access-meta">
            Version <strong data-testid="dashboard-access-version">{baseline.version}</strong> · Catalog{' '}
            <code>{baseline.catalogVersion}</code>
            {baseline.updatedBy?.name || baseline.updatedBy?.email
              ? ` · Last saved by ${baseline.updatedBy?.name || baseline.updatedBy?.email}`
              : ' · Defaults (all pages enabled)'}
            {baseline.updatedAt ? ` · ${new Date(baseline.updatedAt).toLocaleString()}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetDraft}
            disabled={!isDirty || saveBusy || reviewBusy}
            data-testid="reset-draft-button"
            className="min-h-[44px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            Reset draft
          </button>
          <button
            type="button"
            onClick={() => void openReview()}
            disabled={!isDirty || reviewBusy || saveBusy || catalogMismatchDetected}
            data-testid="review-save-button"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 dark:shadow-none"
          >
            {reviewBusy ? 'Preparing review…' : isDirty ? `Review & Save (${changes.length})` : 'Review & Save'}
          </button>
        </div>
      </div>

      {catalogMismatchDetected && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300" data-testid="catalog-mismatch-banner">
          <p className="font-semibold">The dashboard catalog has changed since this editor loaded.</p>
          <p className="mt-1">Reload the page to load the new catalog before saving any changes.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Reload page
          </button>
        </div>
      )}

      {(conflictMessage || catalogMismatch) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" data-testid="version-conflict-banner" role="alert">
          <p className="font-semibold">{conflictMessage}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {catalogMismatch ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Reload page
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void reloadLatestBaseline()}
                data-testid="reload-latest-button"
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Reload latest baseline
              </button>
            )}
            <button
              type="button"
              onClick={resetDraft}
              className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/10"
            >
              Discard draft
            </button>
          </div>
        </div>
      )}

      {backgroundConflict && !conflictMessage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" data-testid="background-conflict-banner" role="status">
          <p className="font-semibold">{backgroundConflict}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void reloadLatestBaseline()}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Reload latest baseline
            </button>
            <button
              type="button"
              onClick={resetDraft}
              className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:text-amber-200 dark:hover:bg-amber-500/10"
            >
              Discard draft
            </button>
          </div>
        </div>
      )}

      {saveError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300" role="alert">
          {saveError}
        </div>
      )}
      {successMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300" role="status" data-testid="dashboard-access-success">
          {successMessage}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Audience tabs" className="inline-flex rounded-xl border border-gray-200 bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
              {DASHBOARD_AUDIENCES.map((surface) => {
                const count = countSurfaceChanges(changes, surface)
                const active = activeSurface === surface
                return (
                  <button
                    key={surface}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSurface(surface)}
                    data-testid={`surface-tab-${surface}`}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
                      active
                        ? 'bg-orange-500 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800'
                    }`}
                  >
                    {DASHBOARD_CATALOGS[surface].label}
                    {count > 0 && (
                      <span
                        className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold ${
                          active ? 'bg-white text-orange-600' : 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                        }`}
                        data-testid={`pending-badge-${surface}`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {pendingCount > 0 ? `${pendingCount} unsaved change${pendingCount === 1 ? '' : 's'} for this audience` : 'No unsaved changes for this audience'}
            </p>
          </div>

          <div className="space-y-4" data-testid={`editor-surface-${activeSurface}`}>
            {activeCatalog.sections.map((section) => (
              <SectionEditor
                key={section.key}
                surface={activeSurface}
                section={section}
                draft={draft}
                baseline={baseline.states}
                onToggleSection={(key) => toggleSection(activeSurface, key)}
                onTogglePage={(key) => togglePage(activeSurface, key)}
              />
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900" aria-labelledby="live-preview-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="live-preview-heading" className="text-base font-bold text-gray-900 dark:text-white">Live simulation</h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Isolated data-free preview. Draft switches update live before publishing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-700" role="group" aria-label="Preview viewport">
                  {(['desktop', 'mobile'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewport(mode)}
                      aria-pressed={viewport === mode}
                      data-testid={`preview-viewport-${mode}`}
                      className={`rounded-md px-3 py-1.5 text-xs font-bold capitalize ${
                        viewport === mode
                          ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                          : 'text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void mintPreviewToken()}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  Refresh preview
                </button>
              </div>
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-950">
              {previewError ? (
                <div className="p-6 text-center text-sm text-red-600">{previewError}</div>
              ) : previewSrc ? (
                <div className={viewport === 'mobile' ? 'mx-auto w-full max-w-[420px]' : 'w-full'}>
                  <iframe
                    ref={iframeRef}
                    key={previewToken}
                    title="Dashboard access isolated preview"
                    src={previewSrc}
                    data-testid="dashboard-access-preview-iframe"
                    className={`block w-full border-0 bg-white ${viewport === 'mobile' ? 'h-[720px]' : 'h-[760px]'}`}
                  />
                </div>
              ) : (
                <div className="flex h-72 items-center justify-center text-sm text-gray-500">Starting preview…</div>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              The preview URL uses a short-lived preview-scoped token in the fragment, verified by the API and cleared from history.
            </p>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900" aria-labelledby="audit-heading" data-testid="dashboard-access-audit">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="audit-heading" className="text-base font-bold text-gray-900 dark:text-white">Recent changes</h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Versioned, audited saves from platform admins.</p>
              </div>
              <button
                type="button"
                onClick={() => void loadAudit(auditPage)}
                disabled={auditLoading}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                {auditLoading ? 'Loading…' : 'Refresh'}
              </button>
            </div>

            {!audit || audit.items.length === 0 ? (
              <p className="mt-4 rounded-xl bg-gray-50 p-4 text-sm text-gray-500 dark:bg-gray-800 dark:text-gray-400" data-testid="audit-empty">
                No changes recorded yet. All pages are enabled by default.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {audit.items.map((item) => {
                  const totals = (item.effectiveSummary as any)?.totals ?? {}
                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-gray-100 p-3 dark:border-gray-800"
                      data-testid={`audit-item-${item.version}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-gray-900 dark:text-white">Version {item.version}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        {item.actorName || item.actorEmail || 'Unknown admin'}
                        {item.actorName && item.actorEmail ? ` · ${item.actorEmail}` : ''}
                      </p>
                      <ul className="mt-2 space-y-1 text-xs text-gray-700 dark:text-gray-300">
                        {(item.rawChanges ?? []).map((change: any) => (
                          <li key={`${change.surface}:${change.entityType}:${change.entityKey}`}>
                            <span className="font-semibold capitalize">{change.surface}:</span>{' '}
                            {change.entityType === 'section'
                              ? getSectionLabel(change.surface, change.entityKey)
                              : getPageLabel(change.surface, change.entityKey)}{' '}
                            — {change.enabled ? 'Accessible' : 'Blocked when opened'}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-xs font-medium text-gray-600 dark:text-gray-400">
                        Newly inaccessible: {Number(totals.newlyHidden ?? 0)} · Restored: {Number(totals.newlyAvailable ?? 0)}
                      </p>
                    </article>
                  )
                })}
                {audit.totalPages > 1 && (
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      disabled={audit.page <= 1}
                      onClick={() => setAuditPage((page) => Math.max(1, page - 1))}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300"
                    >
                      Previous
                    </button>
                    <span className="text-gray-500 dark:text-gray-400">
                      Page {audit.page} of {audit.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={audit.page >= audit.totalPages}
                      onClick={() => setAuditPage((page) => Math.min(audit.totalPages, page + 1))}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 font-semibold text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {reviewData && (
        <ReviewModal
          review={reviewData}
          surfaceChanges={changes}
          busy={saveBusy}
          error={reviewError}
          onCancel={() => {
            if (saveBusy) return
            setReviewData(null)
            setReviewError(null)
          }}
          onConfirm={() => void confirmSave()}
        />
      )}
    </div>
  )
}

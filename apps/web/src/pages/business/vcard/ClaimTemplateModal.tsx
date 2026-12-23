import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import ScrollingVCard, { type ScrollingVCardHandle } from '../../../components/common/ScrollingVCard'
import { businessService, type VCard as ApiVCard } from '../../../services/businessApi'
import { buildBusinessCentres, BIZ_SECTIONS, type BizSectionState, type BizCustomBlock, type BizCustomBlockType } from '../../../services/businessVCardEditorStore'
import { useAuth } from '../../../contexts/AuthContext'
import { SectionCard, countEditableFields, findInvalidBusinessHours, nextHoursDay } from './VCardContentEditorPage'

type BizVCardTemplate = {
  id: string
  templateId: string
  name: string
  description: string
  category: string
  status: string
  membershipSupport: string[]
  features: string[]
  version: number
  businessesUsing: number
  customization: { logo: boolean; banner: boolean; colors: boolean; font: boolean; layout: boolean }
  content?: Record<string, unknown> | null
}

/* Build editor sections from the template content saved by Admin. The
   features list is only a fallback for legacy templates with no content. */
function toEditorSections(t: BizVCardTemplate): BizSectionState[] {
  const rawSections = (t.content as { sections?: Record<string, unknown>[] } | null)?.sections
  const builderSections = Array.isArray(rawSections) ? rawSections : []

  if (builderSections.length > 0) {
    return builderSections
      .filter(section => section.enabled !== false)
      .map((section, idx) => {
        const schemaId = String(section.schemaId ?? section.id ?? '')
        const def = BIZ_SECTIONS.find(d => d.id === schemaId)
        const rawAccess = section.fieldAccess
        const fieldAccess = rawAccess && typeof rawAccess === 'object'
          ? Object.fromEntries(
              Object.entries(rawAccess as Record<string, unknown>).map(([key, allowed]) => [key, allowed === true]),
            )
          : undefined
        return {
          uid: String(section.uid ?? schemaId ?? idx),
          schemaId,
          name: String(section.name ?? def?.name ?? schemaId),
          enabled: true,
          values: (section.values as Record<string, string>) ?? {},
          items: (section.items as Record<string, Record<string, string>[]>) ?? {},
          blocks: Array.isArray(section.blocks) ? section.blocks as BizCustomBlock[] : [],
          order: Array.isArray(section.order) ? section.order as string[] : undefined,
          locked: Boolean(section.locked) || (fieldAccess == null && (def?.locked ?? false)),
          blocksAllowed: !section.locked,
          fieldAccess,
          centre: typeof section.centre === 'string' ? section.centre : undefined,
        } as BizSectionState
      })
  }

  return t.features.map((feature, idx) => {
    const def = BIZ_SECTIONS.find(d => d.id === feature)
    return {
      uid: feature,
      schemaId: feature,
      name: def?.name ?? feature.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      enabled: true,
      values: {},
      items: {},
      blocks: [],
      locked: def?.locked ?? true,
      blocksAllowed: !!def?.blocksAllowed,
      centre: undefined,
      sortOrder: idx,
    } as BizSectionState
  })
}


export default function ClaimTemplateModal({ template, onClose, onClaimed }: {
  template: BizVCardTemplate
  onClose: () => void
  onClaimed: (card: ApiVCard) => void
}) {
  const { user } = useAuth()
  const [sections, setSections] = useState<BizSectionState[]>(() => toEditorSections(template))
  const [expanded, setExpanded] = useState<string | null>(() => sections.find(s => !s.locked)?.uid ?? sections[0]?.uid ?? null)
  const scrollRef = useRef<ScrollingVCardHandle>(null)
  const [scrollActive, setScrollActive] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [claimError, setClaimError] = useState('')
  const [templateMissing, setTemplateMissing] = useState(false)
  const edited = useRef(false)

  /* Refresh the template when the modal opens. The business list can be
     stale if an Admin updated or removed the template after the page loaded. */
  useEffect(() => {
    let cancelled = false
    businessService.listTemplates()
      .then(list => {
        if (cancelled) return
        const latest = list.find(t => t.id === template.templateId)
        if (!latest) {
          setTemplateMissing(true)
          setClaimError('This template is no longer available. Refresh the template list and try again.')
          return
        }
        setTemplateMissing(false)
        if (!edited.current) {
          const fresh = toEditorSections({
            ...template,
            name: latest.name || template.name,
            category: latest.category || template.category,
            content: latest.content ?? template.content,
          })
          setSections(fresh)
          setExpanded(fresh.find(s => !s.locked)?.uid ?? fresh[0]?.uid ?? null)
        }
      })
      .catch(() => { /* claim will surface any real error */ })
    return () => { cancelled = true }
  }, [template.templateId])

  const editableCount = useMemo(() => countEditableFields(sections), [sections])

  const updateValue = (uid: string, key: string, value: string) => {
    edited.current = true
    setSections(prev => prev.map(s => (s.uid === uid ? { ...s, values: { ...s.values, [key]: value } } : s)))
  }

  const updateItem = (uid: string, listKey: string, itemIndex: number, fieldKey: string, value: string) => {
    edited.current = true
    setSections(prev => prev.map(s => {
      if (s.uid !== uid) return s
      const items = (s.items[listKey] ?? []).map((it, j) => (j === itemIndex ? { ...it, [fieldKey]: value } : it))
      return { ...s, items: { ...s.items, [listKey]: items } }
    }))
  }

  const addListItem = (uid: string, listKey: string) => {
    edited.current = true
    setSections(prev => prev.map(s => {
      if (s.uid !== uid) return s
      const def = BIZ_SECTIONS.find(d => d.id === s.schemaId)
      const field = def?.fields.find(f => f.key === listKey)
      const empty: Record<string, string> = {}
      field?.itemFields?.forEach(ifd => { empty[ifd.key] = '' })
      if (s.schemaId === 'hours' && listKey === 'days') {
        empty.day = nextHoursDay(s.items.days ?? [])
      }
      return { ...s, items: { ...s.items, [listKey]: [...(s.items[listKey] ?? []), empty] } }
    }))
  }

  const removeListItem = (uid: string, listKey: string, itemIndex: number) => {
    edited.current = true
    setSections(prev => prev.map(s => {
      if (s.uid !== uid) return s
      const items = (s.items[listKey] ?? []).filter((_, j) => j !== itemIndex)
      return { ...s, items: { ...s.items, [listKey]: items } }
    }))
  }

  const moveListItem = (uid: string, listKey: string, itemIndex: number, dir: -1 | 1) => {
    edited.current = true
    setSections(prev => prev.map(s => {
      if (s.uid !== uid) return s
      const items = [...(s.items[listKey] ?? [])]
      const target = itemIndex + dir
      if (target < 0 || target >= items.length) return s
      const [it] = items.splice(itemIndex, 1)
      items.splice(target, 0, it)
      return { ...s, items: { ...s.items, [listKey]: items } }
    }))
  }

  const handleBlock = (uid: string, op: 'add' | 'update' | 'move' | 'remove', payload: { type?: BizCustomBlockType; blockId?: number; patch?: Partial<BizCustomBlock>; dir?: -1 | 1 }) => {
    edited.current = true
    setSections(prev => prev.map(s => {
      if (s.uid !== uid) return s
      if (op === 'add' && payload.type) {
        const block: BizCustomBlock = { id: Date.now() + Math.floor(Math.random() * 1000), type: payload.type, values: {} }
        return { ...s, blocks: [...s.blocks, block] }
      }
      if (op === 'update' && payload.blockId != null && payload.patch) {
        return { ...s, blocks: s.blocks.map(b => (b.id === payload.blockId ? { ...b, ...payload.patch } : b)) }
      }
      if (op === 'move' && payload.blockId != null && payload.dir) {
        const blocks = [...s.blocks]
        const index = blocks.findIndex(b => b.id === payload.blockId)
        const target = index + payload.dir
        if (index < 0 || target < 0 || target >= blocks.length) return s
        const [b] = blocks.splice(index, 1)
        blocks.splice(target, 0, b)
        return { ...s, blocks }
      }
      if (op === 'remove' && payload.blockId != null) {
        return { ...s, blocks: s.blocks.filter(b => b.id !== payload.blockId) }
      }
      return s
    }))
  }

  const fail = (message: string) => {
    setClaimError(message)
    toast.error(message)
  }

  const handleClaim = async () => {
    setClaimError('')
    const hoursError = findInvalidBusinessHours(sections)
    if (hoursError) {
      fail(hoursError)
      return
    }
    setClaiming(true)
    try {
      /* The business dashboard can be opened before a local business profile
         exists (Central Hub only sends the BUSINESS role). Load it, fall back
         to the permissions endpoint, then create one from the account's
         company name so the first claim is not a dead end. */
      let businesses
      try {
        businesses = await businessService.getMyBusinesses()
      } catch {
        fail('Could not load your business profile. Please refresh the page and try again.')
        return
      }

      let businessId = businesses[0]?.id ?? ''
      if (!businessId) {
        const permissions = await businessService.getBusinessPermissions().catch(() => null)
        businessId = permissions?.business?.id ?? ''
      }

      if (!businessId) {
        const businessName = user?.company_name?.trim()
          || user?.name?.trim()
          || user?.email?.split('@')[0]
          || 'My Business'
        const created = await businessService.createBusiness({ name: businessName, email: user?.email })
        if (!created) {
          fail('We could not create your business profile. Open Settings → My Business, save it, then try again.')
          return
        }
        businessId = created.id
        toast.success('Business profile created — claiming your template')
      }

      /* A card in the business list can outlive the template it points at.
         Verify it still exists and use the latest published content when the
         user has not edited anything in this modal. */
      let sectionsToUse = sections
      try {
        const latestList = await businessService.listTemplates()
        const latest = latestList.find(t => t.id === template.templateId)
        if (!latest) {
          setTemplateMissing(true)
          fail('This template is no longer available. Refresh the template list and try again.')
          return
        }
        setTemplateMissing(false)
        if (!edited.current) {
          sectionsToUse = toEditorSections({
            ...template,
            name: latest.name || template.name,
            category: latest.category || template.category,
            content: latest.content ?? template.content,
          })
          const latestHoursError = findInvalidBusinessHours(sectionsToUse)
          if (latestHoursError) {
            fail(latestHoursError)
            return
          }
        }
      } catch {
        fail('Could not verify this template. Refresh the page and try again.')
        return
      }

      // Claim template via API, keeping the server reason if it is rejected.
      const { card: claimed, error } = await businessService.claimTemplateWithError(businessId, template.templateId)
      if (!claimed) {
        fail(error || 'Could not claim this template.')
        return
      }

      // Save the business's edits (or the latest template content) to the card.
      await businessService.upsertVCardSections(claimed.id, sectionsToUse.map(s => ({
        schema_id: s.schemaId,
        name: s.name,
        locked: s.locked,
        enabled: s.enabled,
        content: {
          values: s.values,
          items: s.items,
          blocks: s.blocks,
          order: s.order ?? [],
          fieldAccess: s.fieldAccess ?? {},
        },
      })))

      toast.success(`"${template.name}" claimed — added to your VCards`)
      onClaimed(claimed)
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Failed to claim template')
    } finally {
      setClaiming(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-gray-900 dark:text-white truncate">Claim & Customise — {template.name}</h4>
            <p className="text-xs text-gray-400 mt-0.5">
              {template.category} — edit only the fields your Admin allows, then it's added to your VCards.
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
            {/* Live preview */}
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h5 className="text-xs font-semibold text-gray-700 dark:text-gray-300">Live Preview</h5>
                <button onClick={() => scrollRef.current?.toggle()} className="px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs font-medium hover:bg-gray-200">
                  {scrollActive ? 'Pause' : 'Resume'}
                </button>
              </div>
              <div className="flex items-start justify-center bg-gradient-to-b from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-900 rounded-xl py-8">
                <ScrollingVCard ref={scrollRef} sections={sections} centres={buildBusinessCentres(sections)} heightClass="h-[58vh]" widthClass="w-[280px] sm:w-[300px]" onStateChange={setScrollActive} />
              </div>
              <p className="text-xs text-gray-400 mt-2 text-center">Hover to scroll · tap to pause — exactly how it renders live.</p>
            </div>

            {/* Editable fields */}
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-3">
                <h5 className="text-xs font-semibold text-gray-700 dark:text-gray-300">Card Components</h5>
                <span className="text-xs text-gray-400">{sections.length} sections · {editableCount} editable fields</span>
              </div>
              <div className="space-y-3">
                {sections.map(section => (
                  <SectionCard
                    key={section.uid}
                    section={section}
                    expanded={expanded === section.uid}
                    onToggle={() => setExpanded(expanded === section.uid ? null : section.uid)}
                    onField={(k, v) => updateValue(section.uid, k, v)}
                    onList={(listKey, i, fk, v) => updateItem(section.uid, listKey, i, fk, v)}
                    onListAdd={(listKey) => addListItem(section.uid, listKey)}
                    onListRemove={(listKey, i) => removeListItem(section.uid, listKey, i)}
                    onListMove={(listKey, i, dir) => moveListItem(section.uid, listKey, i, dir)}
                    onBlock={(op, payload) => handleBlock(section.uid, op, payload)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-700 shrink-0">
          {claimError && (
            <div role="alert" className="mb-2 rounded-lg border border-red-100 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              <p>{claimError}</p>
              {templateMissing && (
                <button type="button" onClick={() => window.location.reload()} className="mt-1 font-semibold underline underline-offset-2 hover:text-red-700 dark:hover:text-red-300">
                  Refresh template list
                </button>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-400">Grey sections are Admin-managed and fixed to the template — they're shown for reference.</span>
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={onClose} disabled={claiming} className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40">Cancel</button>
              <button type="button" onClick={handleClaim} disabled={claiming || templateMissing} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-40">
                {claiming ? 'Claiming...' : 'Claim VCard'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

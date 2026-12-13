import { useEffect, useState } from 'react'
import { adminService } from '../../services/admin'
import type { ActivityLog } from '../../types'

export interface AuditTemplateInfo {
  name: string
  version: string
  templateId: string
  status: string
}

function ModalShell({ title, sub, onClose, children }: {
  title: string
  sub: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-700">
          <div>
            <h4 className="text-xs font-semibold text-gray-800 dark:text-white">{title}</h4>
            <p className="text-xs text-gray-400">{sub}</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}

export function TemplateActivityModal({ template, onClose }: { template: AuditTemplateInfo; onClose: () => void }) {
  const [logs, setLogs] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminService.getActivityLogs({ page: 1, limit: 25, search: template.name })
      .then((res) => setLogs(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false))
  }, [template.name])

  return (
    <ModalShell title="Activity" sub={`Audit history for ${template.name}.`} onClose={onClose}>
      <div className="p-5">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-gray-400">{template.templateId}</span>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-200">v{template.version}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${template.status === 'Published' ? 'bg-green-50 dark:bg-green-500/10 text-green-600' : 'bg-amber-50 dark:bg-amber-500/10 text-amber-600'}`}>{template.status}</span>
        </div>
        {loading ? (
          <p className="text-xs text-gray-400 py-8 text-center">Loading activity logs...</p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-gray-500 py-8 text-center">No activity events logged for this template yet.</p>
        ) : (
          <div className="space-y-1">
            {logs.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-2 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/30">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-gray-700 dark:text-gray-200">{a.action}</p>
                  <p className="text-xs text-gray-400">{a.description || a.module || '—'}</p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  )
}

export function TemplateVersionsModal({ template, onClose }: { template: AuditTemplateInfo; onClose: () => void }) {
  return (
    <ModalShell title="Version History" sub={`Current revision info for ${template.name}.`} onClose={onClose}>
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-gray-400">{template.templateId}</span>
          <span className="text-xs font-medium text-gray-700 dark:text-gray-200">Current: v{template.version}</span>
        </div>
        <div className="flex items-center justify-between px-3 py-3 rounded-xl border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-orange-500/10 text-orange-600 flex items-center justify-center text-xs font-bold shrink-0">
              v{template.version}
            </span>
            <div>
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{template.name}</p>
              <p className="text-xs text-gray-400">Status: {template.status}</p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-green-50 dark:bg-green-500/10 text-green-600 text-xs font-semibold">Active Revision</span>
        </div>
      </div>
    </ModalShell>
  )
}

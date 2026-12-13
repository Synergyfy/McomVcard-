import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import { qrToPng, type QrModuleStyle } from '../../../components/admin/QrCodeSvg'
import type { DynamicQrCodeItem } from '../../../types'

export default function QRDesignSystemPage() {
  const [codes, setCodes] = useState<DynamicQrCodeItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [fg, setFg] = useState('#111827')
  const [bg, setBg] = useState('#FFFFFF')
  const [style, setStyle] = useState<QrModuleStyle>('rounded')
  const [previewPng, setPreviewPng] = useState<string>('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminService.getQrCodes({}).then((res) => {
      const list = Array.isArray(res) ? res : []
      setCodes(list)
      if (list[0]) setSelectedId(list[0].id)
    }).catch(() => setCodes([])).finally(() => setLoading(false))
  }, [])

  const activeQr = codes.find((c) => c.id === selectedId)

  useEffect(() => {
    const target = activeQr?.url || `${window.location.origin}/qr/${activeQr?.card?.slug || selectedId || 'demo'}`
    qrToPng(target, { fg, bg, style, scale: 10 }).then(setPreviewPng).catch(() => setPreviewPng(''))
  }, [activeQr, selectedId, fg, bg, style])

  return (
    <div className="space-y-6">
      <Helmet><title>QR Design System - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5">
        <h1 className="text-base font-bold text-gray-900 dark:text-white">QR Design &amp; Styling Studio</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400">Preview module shapes and brand contrast against live Dynamic QR codes.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 space-y-4 text-xs">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Target Dynamic QR</label>
            {loading ? (
              <p className="text-gray-400">Loading QR codes...</p>
            ) : codes.length === 0 ? (
              <p className="text-gray-500">No dynamic QR codes exist yet — showing sample preview.</p>
            ) : (
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
                {codes.map((c) => <option key={c.id} value={c.id}>{c.title || c.card?.name || c.id}</option>)}
              </select>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Foreground Color</label>
              <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="w-full h-9 rounded border border-gray-200 dark:border-gray-600" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Background Color</label>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-full h-9 rounded border border-gray-200 dark:border-gray-600" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Module Style</label>
            <select value={style} onChange={(e) => setStyle(e.target.value as QrModuleStyle)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white">
              <option value="rounded">Rounded</option>
              <option value="square">Square</option>
              <option value="dots">Dots</option>
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col items-center justify-center space-y-3">
          {previewPng ? (
            <img src={previewPng} alt="Styled QR Preview" className="w-52 h-52 rounded-xl border border-gray-200 dark:border-gray-700" />
          ) : (
            <div className="w-52 h-52 rounded-xl bg-gray-100 dark:bg-gray-700 animate-pulse" />
          )}
          {previewPng && (
            <a
              href={previewPng}
              download={`${activeQr?.card?.slug || selectedId || 'styled'}-qr.png`}
              onClick={() => toast.success('Styled QR downloaded')}
              className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600"
            >
              Download Styled PNG
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

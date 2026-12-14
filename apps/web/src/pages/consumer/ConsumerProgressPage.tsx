import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { consumerService, type ConsumerProgressionSummary } from '../../services/consumer'
import ErrorState from '../../components/common/ErrorState'

export default function ConsumerProgressPage() {
  const [summary, setSummary] = useState<ConsumerProgressionSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [evaluating, setEvaluating] = useState(false)

  const loadProgression = () => {
    setLoading(true)
    setError(false)
    consumerService
      .getProgression()
      .then(setSummary)
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadProgression()
  }, [])

  const handleEvaluate = async () => {
    setEvaluating(true)
    try {
      const res = await consumerService.evaluateProgression()
      setSummary(res.progression)
      if (res.upgraded && res.current_tier) {
        toast.success(`Upgraded to ${res.current_tier.name}!`)
      } else {
        toast.success('Progress evaluated — keep completing milestones to unlock the next level')
      }
    } catch {
      toast.error('Could not evaluate progression right now')
    } finally {
      setEvaluating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (error || !summary) {
    return (
      <div className="space-y-4">
        <Helmet><title>My Level & Progress - Consumer - MCOM VCard</title></Helmet>
        <ErrorState title="Could not load progression" message="Please try again in a moment." onRetry={loadProgression} />
      </div>
    )
  }

  const metricEntries = Object.entries(summary.metrics || {})

  return (
    <div className="space-y-6 pb-8">
      <Helmet><title>My Level & Progress - Consumer - MCOM VCard</title></Helmet>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1">
            <Link to="/c/dashboard" className="hover:underline">Dashboard</Link>
            <span>/</span>
            <span>Level & Progress</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">My Level & Progress</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Track real shares, contact exchanges, redemptions, and tier unlocks
          </p>
        </div>
        <button
          type="button"
          onClick={handleEvaluate}
          disabled={evaluating}
          className="px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700 disabled:opacity-50"
        >
          {evaluating ? 'Evaluating...' : 'Evaluate Eligibility'}
        </button>
      </div>

      {/* Current & Next Tier Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-accent-600 dark:text-accent-400">
            Current Tier
          </span>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            {summary.current_tier?.name || 'Starter'}
          </h2>
          {summary.current_tier && (
            <div className="flex flex-wrap gap-2 text-xs text-gray-600 dark:text-gray-300 pt-1">
              <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800">
                Family Slots: {summary.current_tier.family_card_limit}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800">
                Friend Slots: {summary.current_tier.friend_card_limit}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800">
                {summary.current_tier.e_card_allowed
                  ? `Up to ${summary.current_tier.max_e_cards} eCards`
                  : 'eCards disabled on tier'}
              </span>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Next Milestone
          </span>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            {summary.next_tier ? summary.next_tier.name : 'Top Tier Reached'}
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {summary.next_tier
              ? 'Complete any applicable progression rule below to advance.'
              : 'You have unlocked the highest configured consumer tier.'}
          </p>
          <div className="pt-1 flex gap-2">
            <Link
              to="/c/actions"
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-xs font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700"
            >
              Share / Exchange / Redeem
            </Link>
          </div>
        </div>
      </div>

      {/* Live Metrics */}
      {metricEntries.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {metricEntries.map(([key, value]) => (
            <div key={key} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
              <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {key.replace(/_/g, ' ')}
              </p>
              <p className="text-xl font-bold text-gray-900 dark:text-white mt-1">{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Rules */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-4">
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Progression Rules</h2>
        {summary.rules.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400">No progression rules configured yet.</p>
        ) : (
          <div className="space-y-3">
            {summary.rules.map((rule) => (
              <div key={rule.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-gray-900 dark:text-white">
                      {rule.metric.replace(/_/g, ' ')} → {rule.target_tier_name || 'Next Level'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {rule.source_tier_name ? `From ${rule.source_tier_name}` : 'All starting tiers'}
                      {rule.auto_upgrade ? ' · Auto-upgrades' : ''}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    rule.met
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                  }`}>
                    {rule.current_value} / {rule.threshold}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${rule.met ? 'bg-emerald-500' : 'bg-accent-600'}`}
                    style={{ width: `${Math.min(100, Math.max(0, rule.progress_percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tier Roadmap & Event History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-3">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Available Tiers</h2>
          <div className="space-y-2">
            {summary.tiers.map((tier) => {
              const isCurrent = summary.current_tier?.id === tier.id
              return (
                <div
                  key={tier.id}
                  className={`rounded-xl border p-3 ${
                    isCurrent
                      ? 'border-accent-500 bg-accent-50/50 dark:bg-accent-950/20'
                      : 'border-gray-100 dark:border-gray-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900 dark:text-white">{tier.name}</span>
                    {isCurrent && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent-600 text-white">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {tier.family_card_limit} family · {tier.friend_card_limit} friend ·{' '}
                    {tier.e_card_allowed ? `up to ${tier.max_e_cards} eCards` : 'no eCards'}
                  </p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 space-y-3">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Progression History</h2>
          {summary.events.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400">No tier upgrade events recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {summary.events.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-900 dark:text-white">
                      {ev.from_tier_name || 'Start'} → {ev.to_tier_name || 'Tier'}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {new Date(ev.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {ev.reason || `Method: ${ev.method}`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useNavigate } from 'react-router-dom'
import {
  packagesService,
  type PlanVariantKey,
  type PurchasableAccessPass,
  type PurchasablePlan,
} from '../../services/packages'
import { businessService, type Membership } from '../../services/businessApi'

const VARIANT_KEYS: PlanVariantKey[] = ['standard', 'pro', 'pro_plus']

function currencySymbol(currency?: string): string {
  return currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£'
}

function money(amount: number, currency?: string): string {
  return `${currencySymbol(currency)}${amount.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function durationLabel(days: number): string {
  if (days >= 365 && days % 365 === 0) return `${days / 365} ${days === 365 ? 'year' : 'years'}`
  return `${days} days`
}

function monthlyEquivalent(price: number, days: number, currency?: string): string {
  if (!days || price <= 0) return ''
  const months = days / 30.44
  if (months < 1.5) return ''
  return `${money(price / months, currency)}/mo`
}

function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 13l4 4L19 7" />
    </svg>
  )
}

export default function PlansPage() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<PurchasablePlan[]>([])
  const [accessPasses, setAccessPasses] = useState<PurchasableAccessPass[]>([])
  const [membership, setMembership] = useState<Membership | null>(null)
  const [selectedVariant, setSelectedVariant] = useState<PlanVariantKey>('standard')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    Promise.all([
      packagesService.listPlans(),
      packagesService.listAccessPasses().catch(() => [] as PurchasableAccessPass[]),
      businessService.getMyMemberships().catch(() => [] as Membership[]),
    ])
      .then(([planList, passList, memberships]) => {
        if (cancelled) return
        setPlans(planList)
        setAccessPasses(passList)
        setMembership(memberships.find((m) => m.status === 'active') ?? memberships[0] ?? null)

        const firstPlan = planList[0]
        const firstVariant =
          firstPlan?.variants.find((variant) => variant.price > 0) ?? firstPlan?.variants[0]
        if (firstVariant) setSelectedVariant(firstVariant.key)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load plans. Please try again.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const currency = useMemo(
    () => plans.find((plan) => plan.variants.some((variant) => variant.key === selectedVariant))?.currency ?? plans[0]?.currency,
    [plans, selectedVariant],
  )

  const variantTabs = useMemo(
    () =>
      VARIANT_KEYS.map((key) => {
        const variants = plans
          .map((plan) => plan.variants.find((variant) => variant.key === key))
          .filter((variant): variant is PurchasablePlan['variants'][number] => Boolean(variant))
        const sample = variants[0]
        return {
          key,
          label: sample?.name ?? key,
          note: sample ? durationLabel(sample.durationDays) : '',
          minPrice: variants.length ? Math.min(...variants.map((variant) => variant.price)) : 0,
          hasFree: variants.some((variant) => variant.price === 0),
        }
      }),
    [plans],
  )

  const openCheckout = (plan: PurchasablePlan, variantKey: PlanVariantKey) => {
    navigate(`/plans?plan=${encodeURIComponent(plan.id)}&variant=${variantKey}`)
  }

  const openAccessPassCheckout = (pass: PurchasableAccessPass) => {
    navigate(`/plans?accessPass=${encodeURIComponent(pass.id)}`)
  }

  const currentPlanName = membership?.tier?.name
  const daysLeft = membership?.expires_at
    ? Math.max(0, Math.ceil((new Date(membership.expires_at).getTime() - Date.now()) / 86400000))
    : null

  return (
    <div className="space-y-6 animate-fadeIn">
      <Helmet><title>Plans &amp; Pricing - My Business - MCOMVCard</title></Helmet>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">Business plans</p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">Plans &amp; Pricing</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Every plan configured in the Admin pricing dashboard, with live prices and features.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/plans')}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-orange-200 hover:opacity-95 sm:self-auto dark:shadow-none"
        >
          Go to checkout
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
          </svg>
        </button>
      </div>

      {membership && (
        <div className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm dark:border-orange-500/30 dark:bg-gray-800">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Current plan</p>
              <p className="mt-0.5 text-sm font-bold text-gray-900 dark:text-white">{currentPlanName || 'Active membership'}</p>
            </div>
            <span className="inline-flex items-center self-start rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-600 sm:self-auto dark:bg-emerald-500/10 dark:text-emerald-400">
              {membership.status}{daysLeft !== null ? ` · ${daysLeft} days left` : ''}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-gray-100 bg-white py-16 dark:border-gray-700 dark:bg-gray-800">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
          <p className="text-xs font-semibold text-gray-400">Loading plans…</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center text-sm text-red-600">{error}</div>
      ) : plans.length === 0 && accessPasses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center dark:border-gray-700 dark:bg-gray-800">
          <p className="text-sm font-bold text-gray-900 dark:text-white">No plans or access passes are available yet</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Please contact MCOM Solutions to enable purchases.</p>
        </div>
      ) : (
        <>
          {plans.length > 0 && (
            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">Choose your plan</h2>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    Pick the access level and duration that fits your business.
                  </p>
                </div>
                <span className="text-xs font-semibold text-gray-400">No hidden fees</span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-gray-200 bg-slate-50 p-1.5 dark:border-gray-700 dark:bg-gray-900/40">
                {variantTabs.map((tab) => {
                  const active = selectedVariant === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setSelectedVariant(tab.key)}
                      className={`rounded-xl px-2 py-2.5 text-center transition-all ${
                        active ? 'bg-slate-900 text-white shadow-md dark:bg-orange-500' : 'text-gray-600 hover:bg-white dark:text-gray-300 dark:hover:bg-gray-700'
                      }`}
                    >
                      <span className={`block text-xs font-black sm:text-sm ${active ? 'text-white' : 'text-gray-900 dark:text-white'}`}>
                        {tab.label}
                      </span>
                      <span className={`mt-0.5 block text-xs font-semibold ${active ? 'text-white/70' : 'text-gray-400'}`}>
                        {tab.note}
                      </span>
                      <span className={`mt-0.5 block text-xs font-bold ${active ? 'text-white/85' : 'text-gray-500 dark:text-gray-400'}`}>
                        {tab.hasFree && tab.minPrice === 0 ? 'Free' : `From ${money(tab.minPrice, currency)}`}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {plans.map((plan) => {
                  const variant = plan.variants.find((candidate) => candidate.key === selectedVariant)
                  if (!variant) return null
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => openCheckout(plan, variant.key)}
                      className="group flex h-full flex-col rounded-3xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md dark:border-gray-700 dark:bg-gray-800 dark:hover:border-orange-500/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-black text-gray-900 dark:text-white">{plan.name}</h3>
                          <p className="mt-0.5 text-xs font-bold uppercase tracking-wider text-gray-400">
                            {variant.name} · {durationLabel(variant.durationDays)}
                          </p>
                        </div>
                        {currentPlanName && plan.name.toLowerCase() === currentPlanName.toLowerCase() && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                            Current
                          </span>
                        )}
                      </div>

                      {plan.description && (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{plan.description}</p>
                      )}

                      <div className="mt-4 flex flex-wrap items-end gap-2">
                        <span className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">
                          {money(variant.price, plan.currency)}
                        </span>
                        {variant.price === 0 ? (
                          <span className="mb-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                            Free
                          </span>
                        ) : monthlyEquivalent(variant.price, variant.durationDays, plan.currency) ? (
                          <span className="mb-1 text-xs font-semibold text-gray-400">
                            ≈ {monthlyEquivalent(variant.price, variant.durationDays, plan.currency)}
                          </span>
                        ) : null}
                      </div>

                      <ul className="mt-4 space-y-2">
                        {(variant.features.length > 0
                          ? variant.features
                          : ['Full VCard suite access', 'Standard QR codes', 'Email support']
                        )
                          .slice(0, 5)
                          .map((feature) => (
                            <li key={feature} className="flex items-start gap-2 text-xs leading-snug text-gray-600 dark:text-gray-300">
                              <CheckIcon className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                              {feature}
                            </li>
                          ))}
                      </ul>

                      <div className="mt-auto pt-5">
                        <span className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gray-100 px-4 py-2.5 text-xs font-bold text-gray-700 transition-all group-hover:bg-orange-500 group-hover:text-white dark:bg-gray-700 dark:text-gray-200 dark:group-hover:bg-orange-500 dark:group-hover:text-white">
                          {variant.price === 0 ? 'Activate free access' : 'Buy now'}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {accessPasses.length > 0 && (
            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">Access passes</h2>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  One-off passes with a single price and a fixed number of days.
                </p>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {accessPasses.map((pass) => (
                  <button
                    key={pass.id}
                    type="button"
                    onClick={() => openAccessPassCheckout(pass)}
                    className="group flex h-full flex-col rounded-3xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md dark:border-gray-700 dark:bg-gray-800 dark:hover:border-orange-500/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-gray-900 dark:text-white">{pass.name}</h3>
                        <p className="mt-0.5 text-xs font-bold uppercase tracking-wider text-gray-400">
                          {durationLabel(pass.durationDays)} access
                        </p>
                      </div>
                    </div>

                    {pass.description && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{pass.description}</p>
                    )}

                    <div className="mt-4 flex flex-wrap items-end gap-2">
                      <span className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">
                        {money(pass.price, pass.currency)}
                      </span>
                      {pass.price === 0 ? (
                        <span className="mb-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                          Free
                        </span>
                      ) : (
                        <span className="mb-1 text-xs font-semibold text-gray-400">
                          for {durationLabel(pass.durationDays)}
                        </span>
                      )}
                    </div>

                    <ul className="mt-4 space-y-2">
                      {(pass.features.length > 0
                        ? pass.features
                        : ['Configured business features', 'Full access for the pass duration']
                      )
                        .slice(0, 5)
                        .map((feature) => (
                          <li key={feature} className="flex items-start gap-2 text-xs leading-snug text-gray-600 dark:text-gray-300">
                            <CheckIcon className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                            {feature}
                          </li>
                        ))}
                    </ul>

                    <div className="mt-auto pt-5">
                      <span className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gray-100 px-4 py-2.5 text-xs font-bold text-gray-700 transition-all group-hover:bg-orange-500 group-hover:text-white dark:bg-gray-700 dark:text-gray-200 dark:group-hover:bg-orange-500 dark:group-hover:text-white">
                        {pass.price === 0 ? 'Activate free access' : 'Buy now'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <p className="text-center text-xs text-gray-400">
        Plan changes and payment are completed securely at checkout.
      </p>
    </div>
  )
}

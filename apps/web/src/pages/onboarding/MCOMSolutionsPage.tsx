import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import Logo from '../../components/common/Logo'
import { useAuth } from '../../contexts/AuthContext'
import { inviteQuery } from '../../utils/inviteContext'

/* ------------------------------------------------------------------ */
/*  MCOM Solutions onboarding & SSO bridge page.                       */
/*  Explains how Businesses connect via MCOM Solutions and how         */
/*  Consumers acquire VCards via participating businesses / campaigns. */
/* ------------------------------------------------------------------ */

export default function MCOMSolutionsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const ctx = inviteQuery(searchParams.get('card'), searchParams.get('business'))

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center px-4 py-12">
      <Helmet>
        <title>MCOM Solutions - MCOM VCard</title>
      </Helmet>
      <div className="w-full max-w-lg text-center">
        <div className="flex justify-center mb-6">
          <Logo />
        </div>

        <div className="bg-white rounded-3xl shadow-xl shadow-blue-100/60 border border-gray-100 p-8 sm:p-10">
          <div className="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center mb-6">
            <svg className="w-9 h-9 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-600 text-xs font-bold mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Central Hub SSO
          </span>

          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">MCOM Solutions</h1>
          <p className="mt-3 text-sm text-gray-600 leading-relaxed">
            Business and Consumer accounts sign in through MCOM Solutions Central Hub. Businesses subscribe to a plan and issue VCards, while consumers acquire VCards through participating businesses, campaigns, loyalty milestones, or invitations.
          </p>

          {user && (
            <div className="mt-6 rounded-xl bg-gray-50 border border-gray-100 p-4 text-left">
              <p className="text-xs uppercase tracking-wider text-gray-500 mb-1">Signed in account</p>
              <p className="text-sm font-bold text-gray-800">{user.company_name || user.name || user.email}</p>
              <p className="text-xs text-gray-500">{user.email}</p>
            </div>
          )}

          <div className="mt-7 space-y-3">
            <button
              onClick={() => navigate(`/login${ctx}`)}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white text-sm font-bold hover:opacity-95 transition-all shadow-md"
            >
              Sign in with MCOM Solutions
            </button>
            <Link
              to="/find-a-business"
              className="block w-full py-3 rounded-xl border border-purple-200 text-purple-700 text-sm font-bold hover:bg-purple-50 transition-colors"
            >
              Consumer? Explore Participating Businesses
            </Link>
            <button
              onClick={() => navigate(`/onboarding/choose-membership${ctx}`)}
              className="w-full py-2.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition-colors"
            >
              Compare Business Plans
            </button>
          </div>
        </div>

        <p className="mt-6 text-xs text-gray-500">
          Need help? <Link to="/contact" className="text-blue-600 font-medium hover:underline">Contact us</Link>
        </p>
      </div>
    </div>
  )
}

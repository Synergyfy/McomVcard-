import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'

export default function NotFoundPage() {
  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center px-4 py-16">
      <Helmet>
        <title>Page Not Found - MCOM VCard</title>
      </Helmet>
      <div className="max-w-md w-full bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 text-center space-y-4 shadow-sm">
        <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 font-bold text-lg">
          404
        </span>
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">Page not found</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          The page you requested does not exist or may have been moved.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link
            to="/"
            className="px-4 py-2 rounded-lg bg-accent-600 text-white text-xs font-semibold hover:bg-accent-700"
          >
            Go Home
          </Link>
          <Link
            to="/find-a-business"
            className="px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            Find a Business
          </Link>
        </div>
      </div>
    </main>
  )
}

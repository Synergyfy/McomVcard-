import PlanCheckoutPage from './PlanCheckoutPage'

/**
 * Business dashboard plans page. Reuses the same checkout experience as
 * `/plans` so businesses can select and pay for a plan directly from `/b/plans`.
 */
export default function PlansPage() {
  return <PlanCheckoutPage embedded />
}

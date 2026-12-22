export interface CentralTaxonomyOwner {
  companyIndustry?: string | null
  mcomProfile?: Record<string, unknown> | null
}

export interface BusinessTaxonomyLabels {
  sector: string | null
  category_name: string | null
  sub_category: string | null
}

/**
 * Resolve a business's sector/category/subcategory labels from the owner's
 * canonical Central Hub SSO profile snapshot.
 *
 * Central stores the sector label in `industry` (the legacy column name used
 * by the onboarding picker), the category in `category` and the subcategory
 * in `subCategory`. The legacy local `business_categories` name is used only
 * as a fallback for older rows that do not have a Central snapshot yet.
 */
export function resolveBusinessTaxonomy(
  owner?: CentralTaxonomyOwner | null,
  fallbackCategoryName?: string | null,
): BusinessTaxonomyLabels {
  const profile = owner?.mcomProfile
  const root =
    profile && typeof profile === 'object' && !Array.isArray(profile)
      ? (profile as Record<string, unknown>)
      : {}
  const nestedSource = root.businessProfile
  const nested =
    nestedSource && typeof nestedSource === 'object' && !Array.isArray(nestedSource)
      ? (nestedSource as Record<string, unknown>)
      : {}

  const pick = (...keys: string[]): string | null => {
    for (const source of [nested, root]) {
      for (const key of keys) {
        const value = source[key]
        if (typeof value === 'string' && value.trim()) return value.trim()
      }
    }
    return null
  }

  return {
    sector:
      pick('industry', 'sector', 'sectorName') ??
      (typeof owner?.companyIndustry === 'string' && owner.companyIndustry.trim()
        ? owner.companyIndustry.trim()
        : null) ??
      fallbackCategoryName ??
      null,
    category_name: pick('category', 'categoryName') ?? fallbackCategoryName ?? null,
    sub_category: pick('subCategory', 'sub_category', 'subcategory', 'subCategoryName') ?? null,
  }
}

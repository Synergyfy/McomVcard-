/**
 * Shared dashboard navigation access catalog (single source of truth).
 *
 * Used by:
 *  - the NestJS API (snapshots, validation, guard, preview token)
 *  - the React user runtime (navigation, route gate, denied UX)
 *  - the React admin editor and isolated preview
 *
 * This package is deliberately dependency-light and side-effect free so it can
 * run in Node, browsers and tests alike.
 */
export declare const DASHBOARD_AUDIENCES: readonly ["business", "customer"];
export type DashboardAudience = (typeof DASHBOARD_AUDIENCES)[number];
export declare const ACCESS_ENTITY_TYPES: readonly ["section", "page"];
export type AccessEntityType = (typeof ACCESS_ENTITY_TYPES)[number];
export type AccessErrorCode = 'UNKNOWN_ACCESS_KEY' | 'SURFACE_MISMATCH' | 'CORE_LOCKED' | 'SECTION_NOT_GATEABLE' | 'DUPLICATE_CHANGE' | 'INVALID_ENTITY_TYPE' | 'INVALID_SURFACE';
export interface DashboardPageNav {
    sidebar?: boolean;
    bottom?: boolean;
    more?: boolean;
    drawer?: boolean;
}
export interface DashboardPageView {
    key: string;
    label: string;
    /** Query-string values that select this view of the same page pathname. */
    query?: Record<string, string>;
}
export interface DashboardPageDefinition {
    key: string;
    label: string;
    description?: string;
    icon: string;
    /** Primary navigation href. Omitted for internal/parameter-only pages. */
    href?: string;
    /** Every pathname pattern owned by this page (includes aliases/redirects). */
    routePatterns: string[];
    core?: boolean;
    hiddenInNav?: boolean;
    nav?: DashboardPageNav;
    views?: DashboardPageView[];
    children?: DashboardPageDefinition[];
}
export interface DashboardSectionDefinition {
    key: string;
    label: string;
    description?: string;
    icon?: string;
    pages: DashboardPageDefinition[];
}
export interface DashboardCatalog {
    audience: DashboardAudience;
    surface: DashboardAudience;
    label: string;
    sections: DashboardSectionDefinition[];
}
export interface DashboardAccessStateMap {
    sections: Record<string, boolean>;
    pages: Record<string, boolean>;
}
export type DashboardStatesBySurface = Record<DashboardAudience, DashboardAccessStateMap>;
export interface AccessChange {
    surface: DashboardAudience;
    entityType: AccessEntityType;
    entityKey: string;
    enabled: boolean;
}
export interface NormalizedAccessChange extends AccessChange {
    previousEnabled: boolean;
}
export interface ValidationError {
    code: AccessErrorCode;
    message: string;
    details: Record<string, unknown>;
}
export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
}
export interface EffectiveDecision {
    allowed: boolean;
    pageKey: string;
    sectionKey: string;
    core: boolean;
    /** The page's own switch (missing row => true). Core pages are always true. */
    directEnabled: boolean;
    /** The owning section's switch (sections containing core pages are always true). */
    sectionEnabled: boolean;
    /** True only when every gated ancestor page switch is enabled. */
    ancestorEnabled: boolean;
    /** Every gate that currently blocks this page. */
    blockedBy: Array<{
        entityType: AccessEntityType;
        entityKey: string;
        reason: 'page-disabled' | 'section-disabled' | 'ancestor-disabled';
    }>;
    /** True when the page is blocked by a section/ancestor rather than its own switch. */
    inherited: boolean;
    ancestors: string[];
}
export interface ResolvedNavPage {
    key: string;
    label: string;
    icon: string;
    href: string;
    allowed: boolean;
    core: boolean;
    hiddenInNav: boolean;
    nav: DashboardPageNav;
    decision: EffectiveDecision;
    views?: DashboardPageView[];
    children: ResolvedNavPage[];
}
export interface ResolvedNavSection {
    key: string;
    label: string;
    icon?: string;
    allowed: boolean;
    core: boolean;
    pages: ResolvedNavPage[];
}
export interface ImpactItem {
    pageKey: string;
    pageLabel: string;
    sectionKey: string;
    /** True when the page's own switch changed in this change set. */
    direct: boolean;
    /** True when the change comes from a section or ancestor page switch. */
    inherited: boolean;
    blockedBy: EffectiveDecision['blockedBy'];
}
export interface EffectiveImpact {
    newlyHidden: ImpactItem[];
    newlyAvailable: ImpactItem[];
    hasVisibleChange: boolean;
}
export interface CatalogEntryRef {
    audience: DashboardAudience;
    section: DashboardSectionDefinition;
    page?: DashboardPageDefinition;
    ancestors: DashboardPageDefinition[];
    isChild: boolean;
}
export declare const DASHBOARD_CATALOGS: Record<DashboardAudience, DashboardCatalog>;
export declare function isDashboardAudience(value: unknown): value is DashboardAudience;
export declare function getDashboardCatalog(audience: DashboardAudience): DashboardCatalog;
export declare function computeCatalogVersion(catalogs?: Record<DashboardAudience, DashboardCatalog>): string;
export declare const DASHBOARD_CATALOG_VERSION: string;
export declare function computeAudienceCatalogVersion(audience: DashboardAudience): string;
export interface FlatPageEntry {
    page: DashboardPageDefinition;
    section: DashboardSectionDefinition;
    ancestors: DashboardPageDefinition[];
}
export declare function flattenCatalogPages(catalog: DashboardCatalog): FlatPageEntry[];
export declare function getAllPageKeys(audience: DashboardAudience): string[];
export declare function getAllSectionKeys(audience: DashboardAudience): string[];
export declare function sectionContainsCore(section: DashboardSectionDefinition): boolean;
export declare function isSectionGateable(audience: DashboardAudience, sectionKey: string): boolean;
export declare function findPageDefinition(audience: DashboardAudience, pageKey: string): FlatPageEntry | null;
export declare function findSectionDefinition(audience: DashboardAudience, sectionKey: string): DashboardSectionDefinition | null;
export declare function findEntityEverywhere(entityType: AccessEntityType, entityKey: string): {
    audience: DashboardAudience;
    kind: 'page' | 'section';
}[];
export interface RouteMatch {
    page: DashboardPageDefinition;
    section: DashboardSectionDefinition;
    ancestors: DashboardPageDefinition[];
    params: Record<string, string>;
    pattern: string;
}
export declare function resolveRoute(audience: DashboardAudience, pathname: string): RouteMatch | null;
export declare function resolvePathToPageKey(audience: DashboardAudience, pathname: string): string | null;
export declare function emptyStateMap(): DashboardAccessStateMap;
export declare function missingStatesBySurface(): DashboardStatesBySurface;
export declare function getEntityEnabled(states: DashboardAccessStateMap | null | undefined, entityType: AccessEntityType, entityKey: string): boolean;
export declare function resolveEffectiveDecision(audience: DashboardAudience, states: DashboardAccessStateMap | null | undefined, pageKey: string): EffectiveDecision | null;
/**
 * Build the complete navigation tree for a snapshot.
 *
 * Disabled sections and pages stay in the tree with `allowed: false`; only
 * pages explicitly marked `hiddenInNav` are omitted. Core items are always
 * included. The returned structure is safe to hand to the presentational nav
 * and admin preview components.
 */
export declare function buildNavigationTree(audience: DashboardAudience, states: DashboardAccessStateMap | null | undefined): ResolvedNavSection[];
export declare function validateAccessChanges(changes: AccessChange[]): ValidationResult;
export declare function cloneStates(states: DashboardAccessStateMap | null | undefined): DashboardAccessStateMap;
export declare function cloneStatesBySurface(states: DashboardStatesBySurface): DashboardStatesBySurface;
export declare function applyAccessChanges(states: DashboardAccessStateMap | null | undefined, changes: AccessChange[]): DashboardAccessStateMap;
export declare function applyAccessChangesBySurface(states: DashboardStatesBySurface, changes: AccessChange[]): DashboardStatesBySurface;
/**
 * Compare the actual catalog state before and after. Stale state rows for
 * removed catalog keys are ignored; setting an already-enabled key to true is
 * a no-op and produces no diff.
 */
export declare function computeRawDiff(audience: DashboardAudience, beforeStates: DashboardAccessStateMap | null | undefined, afterStates: DashboardAccessStateMap | null | undefined): NormalizedAccessChange[];
export declare function computeRawDiffBySurface(before: DashboardStatesBySurface, after: DashboardStatesBySurface): NormalizedAccessChange[];
export declare function computeEffectiveImpact(audience: DashboardAudience, beforeStates: DashboardAccessStateMap | null | undefined, afterStates: DashboardAccessStateMap | null | undefined, appliedChanges?: AccessChange[]): EffectiveImpact;
export declare function computeEffectiveImpactBySurface(before: DashboardStatesBySurface, after: DashboardStatesBySurface, appliedChanges?: AccessChange[]): Record<DashboardAudience, EffectiveImpact>;
export interface AudienceResolution {
    audience: DashboardAudience | null;
    reason?: 'UNSUPPORTED_ROLE' | 'AMBIGUOUS_ROLE';
    roles: string[];
}
export declare const BUSINESS_ROLE_NAMES: readonly ["BUSINESS", "BUSINESS_OWNER", "STAFF"];
export declare const CUSTOMER_ROLE_NAMES: readonly ["CUSTOMER"];
export declare const ADMIN_ROLE_NAMES: readonly ["ADMIN"];
export declare function normalizeRoles(input: string | string[] | null | undefined): string[];
/**
 * Derive the dashboard audience exclusively from server-side roles.
 *
 * A base USER role is ignored. Admin accounts have no end-user audience. If a
 * principal carries both business and customer dashboard roles we refuse to
 * guess (fail closed with AMBIGUOUS_ROLE).
 */
export declare function resolveAudienceFromRoles(input: string | string[] | null | undefined): AudienceResolution;
export declare function roleToAudience(input: string | string[] | null | undefined): DashboardAudience | null;
export declare function isAdminRoles(input: string | string[] | null | undefined): boolean;
export declare function getDashboardLandingPath(audience: DashboardAudience): string;
export declare function getPageLabel(audience: DashboardAudience, pageKey: string): string;
export declare function getSectionLabel(audience: DashboardAudience, sectionKey: string): string;
export declare function getDeniedCopy(pageLabel: string): {
    heading: string;
    message: string;
};
export declare function getAllRoutePatterns(audience: DashboardAudience): string[];

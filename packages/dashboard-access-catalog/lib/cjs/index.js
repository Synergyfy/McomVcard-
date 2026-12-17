"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADMIN_ROLE_NAMES = exports.CUSTOMER_ROLE_NAMES = exports.BUSINESS_ROLE_NAMES = exports.DASHBOARD_CATALOG_VERSION = exports.DASHBOARD_CATALOGS = exports.ACCESS_ENTITY_TYPES = exports.DASHBOARD_AUDIENCES = void 0;
exports.isDashboardAudience = isDashboardAudience;
exports.getDashboardCatalog = getDashboardCatalog;
exports.computeCatalogVersion = computeCatalogVersion;
exports.computeAudienceCatalogVersion = computeAudienceCatalogVersion;
exports.flattenCatalogPages = flattenCatalogPages;
exports.getAllPageKeys = getAllPageKeys;
exports.getAllSectionKeys = getAllSectionKeys;
exports.sectionContainsCore = sectionContainsCore;
exports.isSectionGateable = isSectionGateable;
exports.findPageDefinition = findPageDefinition;
exports.findSectionDefinition = findSectionDefinition;
exports.findEntityEverywhere = findEntityEverywhere;
exports.resolveRoute = resolveRoute;
exports.resolvePathToPageKey = resolvePathToPageKey;
exports.emptyStateMap = emptyStateMap;
exports.missingStatesBySurface = missingStatesBySurface;
exports.getEntityEnabled = getEntityEnabled;
exports.resolveEffectiveDecision = resolveEffectiveDecision;
exports.buildNavigationTree = buildNavigationTree;
exports.validateAccessChanges = validateAccessChanges;
exports.cloneStates = cloneStates;
exports.cloneStatesBySurface = cloneStatesBySurface;
exports.applyAccessChanges = applyAccessChanges;
exports.applyAccessChangesBySurface = applyAccessChangesBySurface;
exports.computeRawDiff = computeRawDiff;
exports.computeRawDiffBySurface = computeRawDiffBySurface;
exports.computeEffectiveImpact = computeEffectiveImpact;
exports.computeEffectiveImpactBySurface = computeEffectiveImpactBySurface;
exports.normalizeRoles = normalizeRoles;
exports.resolveAudienceFromRoles = resolveAudienceFromRoles;
exports.roleToAudience = roleToAudience;
exports.isAdminRoles = isAdminRoles;
exports.getDashboardLandingPath = getDashboardLandingPath;
exports.getPageLabel = getPageLabel;
exports.getSectionLabel = getSectionLabel;
exports.getDeniedCopy = getDeniedCopy;
exports.getAllRoutePatterns = getAllRoutePatterns;
exports.DASHBOARD_AUDIENCES = ['business', 'customer'];
exports.ACCESS_ENTITY_TYPES = ['section', 'page'];
/* ------------------------------------------------------------------ */
/*  Canonical catalog                                                  */
/* ------------------------------------------------------------------ */
function page(key, label, icon, href, routePatterns, options = {}) {
    return { key, label, icon, ...(href ? { href } : {}), routePatterns, ...options };
}
const primaryNav = { sidebar: true, drawer: true, more: true };
const BUSINESS_CATALOG = {
    audience: 'business',
    surface: 'business',
    label: 'Business',
    sections: [
        {
            key: 'business.overview',
            label: 'Overview',
            description: 'Core business dashboard and account profile. Always available.',
            pages: [
                page('business.dashboard', 'Dashboard', 'home', '/b/dashboard', ['/b/dashboard', '/dashboard'], {
                    core: true,
                    nav: { ...primaryNav, bottom: true },
                    description: 'Business dashboard home. Always available.',
                }),
                page('business.profile', 'Profile', 'user', '/profile', ['/profile'], {
                    core: true,
                    hiddenInNav: true,
                    description: 'Account profile and recovery. Always available.',
                }),
            ],
        },
        {
            key: 'business.cards',
            label: 'Cards & VCards',
            description: 'Business VCards, short cards, QR codes, eCards, catalog and consumer distribution.',
            pages: [
                page('business.vcards', 'My VCard', 'id-card', '/b/vcards', ['/b/vcards', '/user/vcards', '/user/vcards/create', '/user/templates/:id/customize'], {
                    nav: { ...primaryNav, bottom: true },
                    children: [
                        page('business.vcards.detail', 'VCard Details', 'id-card', undefined, ['/b/vcards/:id'], { hiddenInNav: true }),
                        page('business.vcards.edit', 'Edit VCard', 'edit', undefined, ['/b/vcards/:id/edit', '/user/vcards/:id/edit'], {
                            hiddenInNav: true,
                            views: [
                                { key: 'share', label: 'Share', query: { centre: 'share' } },
                                { key: 'exchange', label: 'Exchange', query: { centre: 'exchange' } },
                                { key: 'redeem', label: 'Redeem', query: { centre: 'redeem' } },
                            ],
                        }),
                    ],
                }),
                page('business.cards', 'My Card', 'card', '/b/cards', ['/b/cards', '/user/cards', '/user/cards/:id/edit'], {
                    nav: { ...primaryNav, bottom: true },
                    children: [
                        page('business.cards.detail', 'Card Details', 'card', undefined, ['/b/cards/:id'], { hiddenInNav: true }),
                        page('business.cards.edit', 'Edit Card', 'edit', undefined, ['/b/cards/:id/edit'], { hiddenInNav: true }),
                    ],
                }),
                page('business.qr', 'Dynamic QR', 'qr', '/b/qr', ['/b/qr'], { hiddenInNav: true }),
                page('business.ecards', 'eCards', 'ticket', '/b/ecards', ['/b/ecards'], { hiddenInNav: true }),
                page('business.catalog', 'Catalog', 'store', '/b/catalog', ['/b/catalog'], { hiddenInNav: true }),
                page('business.distribution', 'Consumer Distribution', 'share', '/b/distribution', ['/b/distribution'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'business.customers',
            label: 'Customers & Appointments',
            description: 'Customer CRM, appointments and Friends & Family.',
            pages: [
                page('business.customers', 'Customers', 'users', '/b/customers', ['/b/customers'], {
                    hiddenInNav: true,
                    children: [
                        page('business.customers.detail', 'Customer Details', 'user', undefined, ['/b/customers/:id'], { hiddenInNav: true }),
                    ],
                }),
                page('business.appointments', 'Appointments', 'calendar', '/b/appointments', ['/b/appointments', '/user/appointments'], {
                    nav: { ...primaryNav, bottom: true },
                }),
                page('business.family', 'Friends & Family', 'family', '/b/family', ['/b/family'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'business.rewards',
            label: 'Rewards',
            description: 'Rewards balance, issuance, campaigns, coupons, cashback and gift cards.',
            pages: [
                page('business.rewards', 'Rewards', 'gift', '/b/rewards', ['/b/rewards'], {
                    hiddenInNav: true,
                    children: [
                        page('business.rewards.issue', 'Issue Reward', 'gift', undefined, ['/b/rewards/issue'], { hiddenInNav: true }),
                        page('business.rewards.campaigns', 'Campaigns', 'rocket', undefined, ['/b/rewards/campaigns'], { hiddenInNav: true }),
                        page('business.rewards.coupons', 'Coupons', 'ticket', undefined, ['/b/rewards/coupons'], { hiddenInNav: true }),
                        page('business.rewards.cashback', 'Cashback', 'rewards', undefined, ['/b/rewards/cashback'], { hiddenInNav: true }),
                        page('business.rewards.gift-cards', 'Gift Cards', 'gift', undefined, ['/b/rewards/gift-cards'], { hiddenInNav: true }),
                        page('business.rewards.history', 'Redemption History', 'history', undefined, ['/b/rewards/history'], { hiddenInNav: true }),
                        page('business.rewards.issued', 'Issued Rewards', 'history', undefined, ['/b/rewards/issued'], { hiddenInNav: true }),
                        page('business.rewards.pending', 'Pending Rewards', 'clock', undefined, ['/b/rewards/pending'], { hiddenInNav: true }),
                    ],
                }),
            ],
        },
        {
            key: 'business.billing',
            label: 'Wallet & Membership',
            description: 'Business wallet and plan/subscription management (business-only).',
            pages: [
                page('business.wallet', 'My Wallet', 'wallet', '/b/wallet', ['/b/wallet'], {
                    nav: primaryNav,
                }),
                page('business.membership', 'Membership', 'sparkles', '/b/membership', ['/b/membership', '/b/membership/payment', '/user/subscription'], {
                    hiddenInNav: true,
                    children: [
                        page('business.membership.plans', 'Plans & Pricing', 'sparkles', undefined, ['/b/membership/plans'], { hiddenInNav: true }),
                        page('business.membership.confirmation', 'Membership Confirmation', 'check', undefined, ['/b/membership/confirmation'], { hiddenInNav: true }),
                    ],
                }),
            ],
        },
        {
            key: 'business.insights',
            label: 'Insights & Tools',
            description: 'Analytics, reports, integrations and support.',
            pages: [
                page('business.analytics', 'Analytics', 'chart', '/b/analytics', ['/b/analytics', '/user/analytics'], { hiddenInNav: true }),
                page('business.reports', 'Reports', 'file', '/b/reports', ['/b/reports'], { hiddenInNav: true }),
                page('business.integrations', 'Integrations', 'plug', '/b/integrations', ['/b/integrations'], { hiddenInNav: true }),
                page('business.help', 'Help & Support', 'help', '/b/help', ['/b/help'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'business.account',
            label: 'Account',
            description: 'Business notices and settings.',
            pages: [
                page('business.notifications', 'Notices & Updates', 'bell', '/b/notifications', ['/b/notifications'], {
                    nav: primaryNav,
                }),
                page('business.settings', 'Settings', 'settings', '/b/settings', ['/b/settings', '/user/settings'], {
                    nav: primaryNav,
                }),
            ],
        },
    ],
};
const CUSTOMER_CATALOG = {
    audience: 'customer',
    surface: 'customer',
    label: 'Customer',
    sections: [
        {
            key: 'customer.home',
            label: 'Home',
            description: 'Core customer dashboard, profile and onboarding. Always available.',
            pages: [
                page('customer.dashboard', 'Dashboard', 'home', '/c/dashboard', ['/c/dashboard'], {
                    core: true,
                    nav: { ...primaryNav, bottom: true },
                    description: 'Customer dashboard home. Always available.',
                }),
                page('customer.profile', 'Profile', 'user', '/profile', ['/profile'], {
                    core: true,
                    hiddenInNav: true,
                    description: 'Account profile and recovery. Always available.',
                }),
                page('customer.setup', 'Consumer Setup', 'sparkles', '/c/setup', ['/c/setup'], {
                    core: true,
                    hiddenInNav: true,
                    description: 'First-time consumer setup. Always available.',
                }),
            ],
        },
        {
            key: 'customer.cards',
            label: 'Cards',
            description: 'Customer VCard and eCards.',
            pages: [
                page('customer.vcard', 'My VCard', 'id-card', '/c/vcard', [
                    '/c/vcard',
                    '/c/cards',
                    '/c/card-designs',
                    '/c/vcard-templates',
                ], {
                    nav: { ...primaryNav, bottom: true },
                    children: [
                        page('customer.vcard.card-editor', 'Card Designer', 'edit', undefined, ['/c/cards/:designId/edit'], { hiddenInNav: true }),
                        page('customer.vcard.template-editor', 'VCard Editor', 'edit', undefined, ['/c/vcard-templates/:id/edit'], { hiddenInNav: true }),
                    ],
                }),
                page('customer.ecards', 'My eCards', 'ticket', '/c/ecards', ['/c/ecards'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'customer.family',
            label: 'Family & Friends',
            description: 'Family and friend subcards.',
            pages: [
                page('customer.family', 'Family & Friends', 'family', '/c/family', ['/c/family'], {
                    nav: primaryNav,
                    children: [
                        page('customer.family.member', 'Family Member', 'user', undefined, ['/c/family/:id'], { hiddenInNav: true }),
                    ],
                }),
            ],
        },
        {
            key: 'customer.wallet',
            label: 'Wallet & Rewards',
            description: 'Wallet, reward history and referrals.',
            pages: [
                page('customer.wallet', 'My Wallet', 'wallet', '/c/wallet', ['/c/wallet'], {
                    nav: { ...primaryNav, bottom: true },
                }),
                page('customer.rewards', 'Rewards', 'rewards', '/c/rewards', ['/c/rewards'], { hiddenInNav: true }),
                page('customer.referrals', 'Referrals', 'share', '/c/referrals', ['/c/referrals'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'customer.activity',
            label: 'Activity',
            description: 'Appointments, notices, activity timeline and wishlist.',
            pages: [
                page('customer.bookings', 'My Appointments', 'calendar', '/c/bookings', ['/c/bookings'], {
                    nav: { ...primaryNav, bottom: true },
                }),
                page('customer.notifications', 'Notices & Updates', 'bell', '/c/notifications', ['/c/notifications'], {
                    nav: primaryNav,
                }),
                page('customer.activity', 'Activity', 'activity', '/c/activity', ['/c/activity'], { hiddenInNav: true }),
                page('customer.wishlist', 'Wishlist', 'heart', '/c/wishlist', ['/c/wishlist'], { hiddenInNav: true }),
            ],
        },
        {
            key: 'customer.account',
            label: 'Account',
            description: 'Membership, settings, progress and actions.',
            pages: [
                page('customer.settings', 'Settings', 'settings', '/c/settings', ['/c/settings'], {
                    nav: primaryNav,
                }),
                page('customer.membership', 'Membership', 'sparkles', '/c/membership', ['/c/membership'], { hiddenInNav: true }),
                page('customer.progress', 'Progress', 'chart', '/c/progress', ['/c/progress'], { hiddenInNav: true }),
                page('customer.actions', 'Share, Exchange & Redeem', 'share', '/c/actions', ['/c/actions'], { hiddenInNav: true }),
            ],
        },
    ],
};
exports.DASHBOARD_CATALOGS = {
    business: BUSINESS_CATALOG,
    customer: CUSTOMER_CATALOG,
};
function isDashboardAudience(value) {
    return typeof value === 'string' && exports.DASHBOARD_AUDIENCES.includes(value);
}
function getDashboardCatalog(audience) {
    return exports.DASHBOARD_CATALOGS[audience];
}
/* ------------------------------------------------------------------ */
/*  Stable catalog version/hash                                        */
/* ------------------------------------------------------------------ */
function stableStringify(value) {
    if (value === null || typeof value !== 'object')
        return JSON.stringify(value);
    if (Array.isArray(value))
        return `[${value.map(stableStringify).join(',')}]`;
    const record = value;
    const keys = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}
function fnv1a64(input) {
    // Two independent 32-bit FNV-1a lanes joined into a 16-char hex digest.
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < input.length; i += 1) {
        const code = input.charCodeAt(i);
        h1 ^= code;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= code + i;
        h2 = Math.imul(h2, 0x811c9dc5) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
function computeCatalogVersion(catalogs = exports.DASHBOARD_CATALOGS) {
    return `dashboard-catalog-v1-${fnv1a64(stableStringify(catalogs))}`;
}
exports.DASHBOARD_CATALOG_VERSION = computeCatalogVersion();
function computeAudienceCatalogVersion(audience) {
    return `dashboard-catalog-v1-${fnv1a64(stableStringify(exports.DASHBOARD_CATALOGS[audience]))}`;
}
function flattenCatalogPages(catalog) {
    const result = [];
    const visit = (section, nodes, ancestors) => {
        for (const node of nodes) {
            result.push({ page: node, section, ancestors });
            if (node.children?.length)
                visit(section, node.children, [...ancestors, node]);
        }
    };
    for (const section of catalog.sections)
        visit(section, section.pages, []);
    return result;
}
function getAllPageKeys(audience) {
    return flattenCatalogPages(getDashboardCatalog(audience)).map((entry) => entry.page.key);
}
function getAllSectionKeys(audience) {
    return getDashboardCatalog(audience).sections.map((section) => section.key);
}
function collectPages(nodes) {
    const result = [];
    for (const node of nodes) {
        result.push(node);
        if (node.children?.length)
            result.push(...collectPages(node.children));
    }
    return result;
}
function sectionContainsCore(section) {
    return collectPages(section.pages).some((node) => node.core === true);
}
function isSectionGateable(audience, sectionKey) {
    const section = getDashboardCatalog(audience).sections.find((item) => item.key === sectionKey);
    return Boolean(section) && !sectionContainsCore(section);
}
function findPageDefinition(audience, pageKey) {
    return flattenCatalogPages(getDashboardCatalog(audience)).find((entry) => entry.page.key === pageKey) ?? null;
}
function findSectionDefinition(audience, sectionKey) {
    return getDashboardCatalog(audience).sections.find((section) => section.key === sectionKey) ?? null;
}
function findEntityEverywhere(entityType, entityKey) {
    const matches = [];
    for (const audience of exports.DASHBOARD_AUDIENCES) {
        const catalog = getDashboardCatalog(audience);
        if (entityType === 'page') {
            if (findPageDefinition(audience, entityKey))
                matches.push({ audience, kind: 'page' });
        }
        else if (catalog.sections.some((section) => section.key === entityKey)) {
            matches.push({ audience, kind: 'section' });
        }
    }
    return matches;
}
function normalizePathname(pathname) {
    let value = String(pathname || '').split('#')[0].split('?')[0].trim();
    if (!value)
        return '/';
    if (!value.startsWith('/'))
        value = `/${value}`;
    value = value.replace(/\/{2,}/g, '/');
    if (value.length > 1)
        value = value.replace(/\/+$/, '');
    return value || '/';
}
function splitSegments(pathname) {
    const normalized = normalizePathname(pathname);
    return normalized === '/' ? [] : normalized.slice(1).split('/');
}
function compilePattern(pattern) {
    const segments = splitSegments(pattern);
    let staticCount = 0;
    let dynamicCount = 0;
    let wildcard = false;
    for (const segment of segments) {
        if (segment === '*')
            wildcard = true;
        else if (segment.startsWith(':'))
            dynamicCount += 1;
        else
            staticCount += 1;
    }
    return { segments, staticCount, dynamicCount, wildcard };
}
function compileCatalogRoutes(audience) {
    const catalog = getDashboardCatalog(audience);
    const routes = [];
    for (const entry of flattenCatalogPages(catalog)) {
        for (const pattern of entry.page.routePatterns) {
            const compiled = compilePattern(pattern);
            routes.push({
                pattern,
                ...compiled,
                page: entry.page,
                section: entry.section,
                ancestors: entry.ancestors,
            });
        }
    }
    // Static segments first, then fewer dynamic segments, wildcard last, longer
    // patterns before shorter ones, deterministic lexical tie-break.
    routes.sort((a, b) => {
        if (a.wildcard !== b.wildcard)
            return a.wildcard ? 1 : -1;
        if (a.staticCount !== b.staticCount)
            return b.staticCount - a.staticCount;
        if (a.dynamicCount !== b.dynamicCount)
            return a.dynamicCount - b.dynamicCount;
        if (a.segments.length !== b.segments.length)
            return b.segments.length - a.segments.length;
        return a.pattern.localeCompare(b.pattern);
    });
    return routes;
}
const compiledRoutesCache = new Map();
function getCompiledRoutes(audience) {
    let routes = compiledRoutesCache.get(audience);
    if (!routes) {
        routes = compileCatalogRoutes(audience);
        compiledRoutesCache.set(audience, routes);
    }
    return routes;
}
function matchPattern(route, pathSegments) {
    const { segments } = route;
    const params = {};
    let pathIndex = 0;
    for (let i = 0; i < segments.length; i += 1) {
        const patternSegment = segments[i];
        if (patternSegment === '*')
            return params;
        if (pathIndex >= pathSegments.length)
            return null;
        const pathSegment = pathSegments[pathIndex];
        if (patternSegment.startsWith(':')) {
            if (!pathSegment)
                return null;
            params[patternSegment.slice(1)] = decodeURIComponent(pathSegment);
            pathIndex += 1;
        }
        else {
            if (patternSegment !== pathSegment)
                return null;
            pathIndex += 1;
        }
    }
    if (pathIndex !== pathSegments.length)
        return null;
    return params;
}
function resolveRoute(audience, pathname) {
    const normalized = normalizePathname(pathname);
    const pathSegments = splitSegments(normalized);
    for (const route of getCompiledRoutes(audience)) {
        const params = matchPattern(route, pathSegments);
        if (params) {
            return {
                page: route.page,
                section: route.section,
                ancestors: route.ancestors,
                params,
                pattern: route.pattern,
            };
        }
    }
    return null;
}
function resolvePathToPageKey(audience, pathname) {
    return resolveRoute(audience, pathname)?.page.key ?? null;
}
/* ------------------------------------------------------------------ */
/*  Effective access decisions                                         */
/* ------------------------------------------------------------------ */
function emptyStateMap() {
    return { sections: {}, pages: {} };
}
function missingStatesBySurface() {
    return { business: emptyStateMap(), customer: emptyStateMap() };
}
function getEntityEnabled(states, entityType, entityKey) {
    if (!states)
        return true;
    const map = entityType === 'section' ? states.sections : states.pages;
    const value = map?.[entityKey];
    return value === undefined ? true : value !== false;
}
function resolveEffectiveDecision(audience, states, pageKey) {
    const entry = findPageDefinition(audience, pageKey);
    if (!entry)
        return null;
    const sectionCore = sectionContainsCore(entry.section);
    const sectionEnabled = entry.page.core || sectionCore ? true : getEntityEnabled(states, 'section', entry.section.key);
    const directEnabled = entry.page.core ? true : getEntityEnabled(states, 'page', entry.page.key);
    const ancestorResults = entry.ancestors.map((ancestor) => ({
        key: ancestor.key,
        enabled: ancestor.core ? true : getEntityEnabled(states, 'page', ancestor.key),
    }));
    const ancestorEnabled = ancestorResults.every((item) => item.enabled);
    if (entry.page.core) {
        return {
            allowed: true,
            pageKey: entry.page.key,
            sectionKey: entry.section.key,
            core: true,
            directEnabled: true,
            sectionEnabled: true,
            ancestorEnabled: true,
            blockedBy: [],
            inherited: false,
            ancestors: entry.ancestors.map((ancestor) => ancestor.key),
        };
    }
    const blockedBy = [];
    if (!sectionEnabled) {
        blockedBy.push({ entityType: 'section', entityKey: entry.section.key, reason: 'section-disabled' });
    }
    for (const ancestor of ancestorResults) {
        if (!ancestor.enabled) {
            blockedBy.push({ entityType: 'page', entityKey: ancestor.key, reason: 'ancestor-disabled' });
        }
    }
    if (!directEnabled) {
        blockedBy.push({ entityType: 'page', entityKey: entry.page.key, reason: 'page-disabled' });
    }
    const allowed = blockedBy.length === 0;
    return {
        allowed,
        pageKey: entry.page.key,
        sectionKey: entry.section.key,
        core: false,
        directEnabled,
        sectionEnabled,
        ancestorEnabled,
        blockedBy,
        inherited: !allowed && blockedBy.some((item) => item.reason !== 'page-disabled'),
        ancestors: entry.ancestors.map((ancestor) => ancestor.key),
    };
}
/* ------------------------------------------------------------------ */
/*  Navigation builder (never filters disabled entries)                */
/* ------------------------------------------------------------------ */
function buildResolvedPage(audience, states, node) {
    const decision = resolveEffectiveDecision(audience, states, node.key);
    const children = (node.children ?? [])
        .filter((child) => !child.hiddenInNav)
        .map((child) => buildResolvedPage(audience, states, child));
    return {
        key: node.key,
        label: node.label,
        icon: node.icon,
        href: node.href ?? node.routePatterns[0] ?? '#',
        allowed: decision.allowed,
        core: Boolean(node.core),
        hiddenInNav: Boolean(node.hiddenInNav),
        nav: node.nav ?? {},
        decision,
        ...(node.views ? { views: node.views } : {}),
        children,
    };
}
/**
 * Build the complete navigation tree for a snapshot.
 *
 * Disabled sections and pages stay in the tree with `allowed: false`; only
 * pages explicitly marked `hiddenInNav` are omitted. Core items are always
 * included. The returned structure is safe to hand to the presentational nav
 * and admin preview components.
 */
function buildNavigationTree(audience, states) {
    const catalog = getDashboardCatalog(audience);
    return catalog.sections.map((section) => {
        const sectionCore = sectionContainsCore(section);
        const sectionEnabled = sectionCore ? true : getEntityEnabled(states, 'section', section.key);
        const pages = section.pages
            .filter((node) => !node.hiddenInNav)
            .map((node) => buildResolvedPage(audience, states, node));
        return {
            key: section.key,
            label: section.label,
            icon: section.icon,
            allowed: sectionEnabled,
            core: sectionCore,
            pages,
        };
    });
}
/* ------------------------------------------------------------------ */
/*  Validation, apply, diff and effective impact                       */
/* ------------------------------------------------------------------ */
function validateAccessChanges(changes) {
    const errors = [];
    const seen = new Set();
    for (const change of changes) {
        const surface = change?.surface;
        const entityType = change?.entityType;
        const entityKey = change?.entityKey;
        if (!isDashboardAudience(surface)) {
            errors.push({
                code: 'INVALID_SURFACE',
                message: `Unknown dashboard surface "${String(surface)}"`,
                details: { surface, entityKey, entityType },
            });
            continue;
        }
        if (!exports.ACCESS_ENTITY_TYPES.includes(String(entityType))) {
            errors.push({
                code: 'INVALID_ENTITY_TYPE',
                message: `Unknown access entity type "${String(entityType)}"`,
                details: { surface, entityKey, entityType },
            });
            continue;
        }
        if (typeof entityKey !== 'string' || !entityKey.trim()) {
            errors.push({
                code: 'UNKNOWN_ACCESS_KEY',
                message: 'Access entity key is required',
                details: { surface, entityKey, entityType },
            });
            continue;
        }
        const duplicateKey = `${surface}:${entityType}:${entityKey}`;
        if (seen.has(duplicateKey)) {
            errors.push({
                code: 'DUPLICATE_CHANGE',
                message: `Duplicate change for ${entityType} "${entityKey}" in ${surface}`,
                details: { surface, entityKey, entityType },
            });
            continue;
        }
        seen.add(duplicateKey);
        const catalog = getDashboardCatalog(surface);
        if (entityType === 'page') {
            const entry = findPageDefinition(surface, entityKey);
            if (!entry) {
                const other = exports.DASHBOARD_AUDIENCES.filter((aud) => aud !== surface).find((aud) => findPageDefinition(aud, entityKey));
                if (other) {
                    errors.push({
                        code: 'SURFACE_MISMATCH',
                        message: `Page "${entityKey}" belongs to the ${other} audience, not ${surface}`,
                        details: { surface, expectedSurface: other, entityKey, entityType, pageKey: entityKey },
                    });
                }
                else {
                    errors.push({
                        code: 'UNKNOWN_ACCESS_KEY',
                        message: `Unknown page key "${entityKey}" for ${surface}`,
                        details: { surface, entityKey, entityType, pageKey: entityKey },
                    });
                }
                continue;
            }
            if (entry.page.core) {
                errors.push({
                    code: 'CORE_LOCKED',
                    message: `${entry.page.label} is always available and cannot be disabled`,
                    details: { surface, entityKey, entityType, pageKey: entityKey, reason: 'core-page' },
                });
            }
            continue;
        }
        const section = catalog.sections.find((item) => item.key === entityKey);
        if (!section) {
            const other = exports.DASHBOARD_AUDIENCES.filter((aud) => aud !== surface).find((aud) => getDashboardCatalog(aud).sections.some((item) => item.key === entityKey));
            if (other) {
                errors.push({
                    code: 'SURFACE_MISMATCH',
                    message: `Section "${entityKey}" belongs to the ${other} audience, not ${surface}`,
                    details: { surface, expectedSurface: other, entityKey, entityType, sectionKey: entityKey },
                });
            }
            else {
                errors.push({
                    code: 'UNKNOWN_ACCESS_KEY',
                    message: `Unknown section key "${entityKey}" for ${surface}`,
                    details: { surface, entityKey, entityType, sectionKey: entityKey },
                });
            }
            continue;
        }
        if (sectionContainsCore(section)) {
            errors.push({
                code: 'SECTION_NOT_GATEABLE',
                message: `Section "${section.label}" contains always-on core pages and cannot be disabled as a whole`,
                details: { surface, entityKey, entityType, sectionKey: entityKey, reason: 'contains-core-pages' },
            });
        }
    }
    return { valid: errors.length === 0, errors };
}
function cloneStates(states) {
    return {
        sections: { ...(states?.sections ?? {}) },
        pages: { ...(states?.pages ?? {}) },
    };
}
function cloneStatesBySurface(states) {
    return {
        business: cloneStates(states.business),
        customer: cloneStates(states.customer),
    };
}
function applyAccessChanges(states, changes) {
    const next = cloneStates(states);
    for (const change of changes) {
        if (change.entityType === 'section')
            next.sections[change.entityKey] = change.enabled;
        else
            next.pages[change.entityKey] = change.enabled;
    }
    return next;
}
function applyAccessChangesBySurface(states, changes) {
    const next = cloneStatesBySurface(states);
    for (const change of changes) {
        if (!isDashboardAudience(change.surface))
            continue;
        const target = next[change.surface];
        if (change.entityType === 'section')
            target.sections[change.entityKey] = change.enabled;
        else
            target.pages[change.entityKey] = change.enabled;
    }
    return next;
}
/**
 * Compare the actual catalog state before and after. Stale state rows for
 * removed catalog keys are ignored; setting an already-enabled key to true is
 * a no-op and produces no diff.
 */
function computeRawDiff(audience, beforeStates, afterStates) {
    const catalog = getDashboardCatalog(audience);
    const changes = [];
    for (const section of catalog.sections) {
        const previousEnabled = getEntityEnabled(beforeStates, 'section', section.key);
        const nextEnabled = getEntityEnabled(afterStates, 'section', section.key);
        if (previousEnabled !== nextEnabled) {
            changes.push({
                surface: audience,
                entityType: 'section',
                entityKey: section.key,
                enabled: nextEnabled,
                previousEnabled,
            });
        }
        for (const entry of flattenCatalogPages({ ...catalog, sections: [section] })) {
            const prev = getEntityEnabled(beforeStates, 'page', entry.page.key);
            const next = getEntityEnabled(afterStates, 'page', entry.page.key);
            if (prev !== next) {
                changes.push({
                    surface: audience,
                    entityType: 'page',
                    entityKey: entry.page.key,
                    enabled: next,
                    previousEnabled: prev,
                });
            }
        }
    }
    return changes;
}
function computeRawDiffBySurface(before, after) {
    return exports.DASHBOARD_AUDIENCES.flatMap((audience) => computeRawDiff(audience, before[audience], after[audience]));
}
function changedKeySet(changes, surface) {
    const set = new Set();
    for (const change of changes ?? []) {
        if (change.surface !== surface)
            continue;
        set.add(`${change.entityType}:${change.entityKey}`);
    }
    return set;
}
function computeEffectiveImpact(audience, beforeStates, afterStates, appliedChanges) {
    const catalog = getDashboardCatalog(audience);
    const changed = changedKeySet(appliedChanges, audience);
    const newlyHidden = [];
    const newlyAvailable = [];
    const seenHidden = new Set();
    const seenAvailable = new Set();
    for (const entry of flattenCatalogPages(catalog)) {
        if (entry.page.core)
            continue;
        const before = resolveEffectiveDecision(audience, beforeStates, entry.page.key);
        const after = resolveEffectiveDecision(audience, afterStates, entry.page.key);
        if (!before || !after)
            continue;
        const ownStateChanged = changed.has(`page:${entry.page.key}`);
        if (before.allowed && !after.allowed) {
            if (seenHidden.has(entry.page.key))
                continue;
            seenHidden.add(entry.page.key);
            newlyHidden.push({
                pageKey: entry.page.key,
                pageLabel: entry.page.label,
                sectionKey: entry.section.key,
                direct: ownStateChanged ||
                    after.blockedBy.some((item) => item.entityType === 'page' && item.entityKey === entry.page.key),
                inherited: after.blockedBy.some((item) => !(item.entityType === 'page' && item.entityKey === entry.page.key)),
                blockedBy: after.blockedBy,
            });
        }
        else if (!before.allowed && after.allowed) {
            if (seenAvailable.has(entry.page.key))
                continue;
            seenAvailable.add(entry.page.key);
            const direct = changed.has(`page:${entry.page.key}`);
            newlyAvailable.push({
                pageKey: entry.page.key,
                pageLabel: entry.page.label,
                sectionKey: entry.section.key,
                direct,
                inherited: !direct,
                blockedBy: [],
            });
        }
    }
    return {
        newlyHidden,
        newlyAvailable,
        hasVisibleChange: newlyHidden.length > 0 || newlyAvailable.length > 0,
    };
}
function computeEffectiveImpactBySurface(before, after, appliedChanges) {
    return {
        business: computeEffectiveImpact('business', before.business, after.business, appliedChanges),
        customer: computeEffectiveImpact('customer', before.customer, after.customer, appliedChanges),
    };
}
exports.BUSINESS_ROLE_NAMES = ['BUSINESS', 'BUSINESS_OWNER', 'STAFF'];
exports.CUSTOMER_ROLE_NAMES = ['CUSTOMER'];
exports.ADMIN_ROLE_NAMES = ['ADMIN'];
function normalizeRoles(input) {
    const list = Array.isArray(input) ? input : input ? [input] : [];
    return list.map((role) => String(role || '').trim().toUpperCase()).filter(Boolean);
}
/**
 * Derive the dashboard audience exclusively from server-side roles.
 *
 * A base USER role is ignored. Admin accounts have no end-user audience. If a
 * principal carries both business and customer dashboard roles we refuse to
 * guess (fail closed with AMBIGUOUS_ROLE).
 */
function resolveAudienceFromRoles(input) {
    const roles = normalizeRoles(input);
    const isBusiness = roles.some((role) => exports.BUSINESS_ROLE_NAMES.includes(role));
    const isCustomer = roles.some((role) => exports.CUSTOMER_ROLE_NAMES.includes(role));
    if (isBusiness && isCustomer) {
        return { audience: null, reason: 'AMBIGUOUS_ROLE', roles };
    }
    if (isBusiness)
        return { audience: 'business', roles };
    if (isCustomer)
        return { audience: 'customer', roles };
    return { audience: null, reason: 'UNSUPPORTED_ROLE', roles };
}
function roleToAudience(input) {
    return resolveAudienceFromRoles(input).audience;
}
function isAdminRoles(input) {
    const roles = normalizeRoles(input);
    return roles.some((role) => exports.ADMIN_ROLE_NAMES.includes(role));
}
/* ------------------------------------------------------------------ */
/*  Presentation helpers                                               */
/* ------------------------------------------------------------------ */
function getDashboardLandingPath(audience) {
    return audience === 'business' ? '/b/dashboard' : '/c/dashboard';
}
function getPageLabel(audience, pageKey) {
    return findPageDefinition(audience, pageKey)?.page.label ?? pageKey;
}
function getSectionLabel(audience, sectionKey) {
    return findSectionDefinition(audience, sectionKey)?.label ?? sectionKey;
}
function getDeniedCopy(pageLabel) {
    return {
        heading: "You can't access this page for now",
        message: `${pageLabel} is currently unavailable for your account. Please contact your account manager for assistance.`,
    };
}
function getAllRoutePatterns(audience) {
    return flattenCatalogPages(getDashboardCatalog(audience)).flatMap((entry) => entry.page.routePatterns.map((pattern) => `${entry.page.key}::${pattern}`));
}

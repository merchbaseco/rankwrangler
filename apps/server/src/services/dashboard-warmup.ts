import {
    defaultExploreFilters,
    defaultExplorePage,
    defaultKeywordFilters,
    defaultKeywordPage,
} from '@/api/dashboard-default-views';
import {
    appKeywordDirectoryInput,
    keywordDirectoryFacetsInput,
} from '@/api/keyword-directory-input';
import { appProductSearchInput, productSearchFacetsInput } from '@/api/product-search-input';
import { runBackground, runInteractive } from '@/db/index';
import { readKeywordDirectoryWithDetail } from '@/db/keyword-directory';
import { warmProductSamplePages } from '@/db/product-search-scope';
import {
    readCachedKeywordDirectoryFacets,
    readCachedProductSearchFacets,
} from './dashboard-aggregates';
import { searchAppProducts } from './product-app-search';
import { readSalesCurveFit } from './sales-curve';

const DASHBOARD_WARM_DELAY_MS = 15_000;

export const scheduleStartupWarmup = (warmSigningKeys: () => Promise<void>) => {
    if (process.env.NODE_ENV !== 'development') {
        warmSigningKeys().catch(error =>
            console.error('[Server] Signing key warm-up failed:', error)
        );
    }
    setTimeout(() => {
        warmDashboard()
            .then(() => runBackground(warmProductSamplePages))
            .catch(error => console.error('[Server] Dashboard warm-up failed:', error));
    }, DASHBOARD_WARM_DELAY_MS).unref();
};

// WARNING: The database allows few connections, so keep these reads one at a time.
const warmDashboard = () =>
    runInteractive(async () => {
        const started = performance.now();
        await readCachedProductSearchFacets(productSearchFacetsInput.parse(defaultExploreFilters));
        await readCachedKeywordDirectoryFacets(
            keywordDirectoryFacetsInput.parse(defaultKeywordFilters)
        );
        await searchAppProducts(appProductSearchInput.parse(defaultExplorePage));
        await readSalesCurveFit();
        await readKeywordDirectoryWithDetail(appKeywordDirectoryInput.parse(defaultKeywordPage));
        const ms = Math.round(performance.now() - started);
        console.log(`[Server] Dashboard reads warmed in ${ms}ms`);
    });

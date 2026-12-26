import { sql } from 'drizzle-orm';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { bsrSparklinePointsColumn, sampleBsrSparkline } from '@/db/product/product-bsr-sparklines';
import {
    type StoredEnrichmentRow,
    storedEnrichment,
    storedEnrichmentColumn,
} from '@/db/product/product-stored-enrichment';
import type { ProductExtraColumn } from '@/db/product-search';
import { measure } from '@/utils/request-timing';
import { createProductSearch } from './product-search';

const searchProducts = createProductSearch<AppColumns>({ displayEstimates: true });

export const searchAppProducts = async (
    input: StoredProductSearchInput & { recordInterest?: boolean },
    owner?: string
) => {
    const { recordInterest = true, ...search } = input;
    const now = new Date();
    const extra: ProductExtraColumn<AppColumns> = product => sql`jsonb_build_object(
        'stored', ${storedEnrichmentColumn(product.marketplaceId, product.asin)},
        'bsr', ${bsrSparklinePointsColumn(product.id, now)})`;
    const result = await measure('search', () =>
        searchProducts(search, { recordInterest, extra, owner })
    );
    return {
        ...result,
        items: result.items.map(({ extra: columns, ...item }) => {
            const source = {
                marketplaceId: item.marketplaceId,
                asin: item.asin,
                title: item.title,
                thumbnailUrl: item.imageUrl,
            };
            const stored = storedEnrichment(source, columns?.stored ?? null);
            return {
                ...item,
                shortName: stored.shortName,
                cutoutThumbnailUrl: stored.cutoutThumbnailUrl,
                bsr30d: sampleBsrSparkline(columns?.bsr ?? [], now),
            };
        }),
    };
};

interface AppColumns {
    stored: StoredEnrichmentRow | null;
    bsr: [number, number][];
}

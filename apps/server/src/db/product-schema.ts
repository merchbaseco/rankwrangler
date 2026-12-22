import { sql } from 'drizzle-orm';
import {
    bigint,
    boolean,
    check,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';
import { KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD } from '@/services/keepa-refresh-policy';
import type { AmazonListingStatus } from '@/types';
import {
    keepaRefreshDueAt,
    keepaRefreshTracked,
    spApiBlindspotDueAt,
    spApiBlindspotTracked,
    spApiRefreshDueAt,
    spApiRefreshTracked,
} from './product-refresh-due';
import { productBrandKey } from './product-brand-key';
import { productSearchDocument } from './product-search-document';

export const products = pgTable(
    'products',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        marketplaceId: text('marketplace_id').notNull(),
        // The family ASIN: the variation parent when the listing has size/color variants (they all
        // share its rank), else the listing itself. Variant ASINs resolve through product_asin_aliases.
        asin: text('asin').notNull(),
        // One variant of the family, used where only a buyable ASIN answers (Keepa price and
        // monthly sales). Null for a listing without variants.
        representativeAsin: text('representative_asin'),
        // When SP-API last reported this listing's variation relationships.
        variationsCheckedAt: timestamp('variations_checked_at', { mode: 'date' }),
        dateFirstAvailable: timestamp('date_first_available', { mode: 'date' }),
        thumbnailUrl: text('thumbnail_url'),
        title: text('title'),
        brand: text('brand'),
        isMerchListing: boolean('is_merch_listing').notNull().default(false),
        amazonListingStatus: text('amazon_listing_status')
            .$type<AmazonListingStatus>()
            .notNull()
            .default('active'),
        bullet1: text('bullet_1'),
        bullet2: text('bullet_2'),
        rootCategoryId: bigint('root_category_id', { mode: 'number' }),
        rootCategoryBsr: integer('root_category_bsr'),
        facetsState: text('facets_state').notNull().default('pending'),
        facetsUpdatedAt: timestamp('facets_updated_at', { mode: 'date' }),
        // Whether the Product carries any semantic facet (its niche). Written with the facet links
        // (product-facet-store, merge-products), so Explore reads a column, not a per-row probe.
        hasNiche: boolean('has_niche').notNull().default(false),
        spApiFetchedAt: timestamp('sp_api_fetched_at', { mode: 'date' }),
        spApiResolvedAt: timestamp('sp_api_resolved_at', { mode: 'date' }),
        historyAdmissionState: text('history_admission_state')
            .$type<'notAdmitted' | 'admitted' | 'paused'>()
            .notNull()
            .default('notAdmitted'),
        historyAdmissionReason: text('history_admission_reason').$type<'legacy' | 'capacity'>(),
        historyAdmittedAt: timestamp('history_admitted_at', { mode: 'date' }),
        keepaFetchedAt: timestamp('keepa_fetched_at', { mode: 'date' }),
        keepaSourceUpdatedAt: timestamp('keepa_source_updated_at', { mode: 'date' }),
        keepaFirstTrackedAt: timestamp('keepa_first_tracked_at', { mode: 'date' }),
        keepaRootCategoryId: bigint('keepa_root_category_id', { mode: 'number' }),
        keepaCurrentBsr: integer('keepa_current_bsr'),
        keepaCurrentNewPrice: integer('keepa_current_new_price'),
        keepaMonthlySold: integer('keepa_monthly_sold'),
        keepaBsrAverage30: integer('keepa_bsr_average_30'),
        keepaBsrAverage90: integer('keepa_bsr_average_90'),
        // WARNING: Not a sales count. Keepa sees one drop per sample, so daily sellers are undercounted (2026-11).
        keepaSalesRankDrops30: integer('keepa_sales_rank_drops_30'),
        keepaSalesRankDrops90: integer('keepa_sales_rank_drops_90'),
        keepaSalesRankDrops180: integer('keepa_sales_rank_drops_180'),
        keepaSalesRankDrops365: integer('keepa_sales_rank_drops_365'),
        createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    },
    table => ({
        marketplaceAsinIdx: uniqueIndex('products_marketplace_asin_idx').on(
            table.marketplaceId,
            table.asin
        ),
        facetsStateCheck: check(
            'products_facets_state_check',
            sql`${table.facetsState} in ('pending', 'ready', 'error')`
        ),
        amazonListingStatusCheck: check(
            'products_amazon_listing_status_check',
            sql`${table.amazonListingStatus} in ('active', 'deleted')`
        ),
        historyAdmissionCheck: check(
            'products_history_admission_check',
            sql`(
                (${table.historyAdmissionState} = 'notAdmitted'
                    AND ${table.historyAdmissionReason} IS NULL
                    AND ${table.historyAdmittedAt} IS NULL)
                OR (${table.historyAdmissionState} = 'admitted'
                    AND ${table.historyAdmissionReason} IN ('legacy', 'capacity')
                    AND ${table.historyAdmissionReason} IS NOT NULL
                    AND ${table.historyAdmittedAt} IS NOT NULL)
                OR (${table.historyAdmissionState} = 'paused'
                    AND ${table.historyAdmissionReason} = 'capacity'
                    AND ${table.historyAdmissionReason} IS NOT NULL)
            )`
        ),
        searchDocumentIdx: index('products_search_document_idx').using(
            'gin',
            productSearchDocument(table)
        ),
        marketplaceCreatedIdx: index('products_marketplace_created_idx').on(
            table.marketplaceId,
            table.createdAt.desc(),
            table.id.asc()
        ),
        marketplaceBsrIdx: index('products_marketplace_bsr_idx').on(
            table.marketplaceId,
            table.rootCategoryBsr.asc().nullsLast(),
            table.id.asc()
        ),
        // Explore's published windows (last 60 days / year) and first-available sorts range-scan
        // this instead of sorting or filtering the whole marketplace.
        marketplaceFirstAvailableIdx: index('products_marketplace_first_available_idx').on(
            table.marketplaceId,
            table.dateFirstAvailable.desc().nullsLast(),
            table.id.asc()
        ),
        // Brand design counts and Explore's brand filter compare the normalized brand; this makes
        // them index reads instead of a regexp over every Product.
        brandKeyIdx: index('products_marketplace_brand_key_idx').on(
            table.marketplaceId,
            productBrandKey(table.brand)
        ),
        variationsUncheckedIdx: index('products_variations_unchecked_idx')
            .on(table.createdAt)
            .where(sql`${table.variationsCheckedAt} IS NULL`),
        // History admission's next candidates, best BSR first. Admitted rows leave the index, so
        // the minute job reads only the waiting cohort instead of walking the admitted range.
        historyAdmissionCandidateIdx: index('products_history_admission_candidate_idx')
            .on(table.rootCategoryBsr, table.createdAt, table.id)
            .where(
                sql`${table.historyAdmissionState} <> 'admitted'
                    AND ${table.amazonListingStatus} = 'active' AND ${table.isMerchListing}
                    AND ${table.rootCategoryBsr} < ${sql.raw(String(KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD))}`
            ),
        // Due-at expression indexes (product-refresh-due): each refresh listing reads only due
        // rows, most overdue first, however many Products are fresh.
        spApiRefreshDueIdx: index('products_spapi_refresh_due_idx')
            .on(spApiRefreshDueAt(table), table.id)
            .where(spApiRefreshTracked(table)),
        spApiBlindspotDueIdx: index('products_spapi_blindspot_due_idx')
            .on(spApiBlindspotDueAt(table), table.createdAt, table.id)
            .where(spApiBlindspotTracked(table)),
        keepaRefreshDueIdx: index('products_keepa_refresh_due_idx')
            .on(keepaRefreshDueAt(table))
            .where(keepaRefreshTracked(table)),
        keepaRefreshCandidateIdx: index('products_keepa_refresh_candidate_idx').on(
            table.isMerchListing,
            table.rootCategoryBsr,
            table.keepaFetchedAt
        ),
    })
);

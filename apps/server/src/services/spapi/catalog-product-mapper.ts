import type { MerchListingClassification } from '@/services/merch-listing-classification';
import type { SpApiProduct } from '@/types';
import { getRootCategoryId } from '@/types/amazon-root-categories';
import { type CatalogItem, readVariationFamily, VariantSchema } from './search-catalog-items-schema';

export const mapSpApiCatalogItem = (
    item: CatalogItem,
    marketplaceId: string,
    fetchedAt: string,
    merch: MerchListingClassification
): SpApiProduct => {
    const asin = item.asin;
    const productSiteLaunchDate = item.attributes?.product_site_launch_date?.find(
        entry => entry.marketplace_id === marketplaceId
    );
    const dateFirstAvailable = productSiteLaunchDate?.value
        ? new Date(productSiteLaunchDate.value).toISOString().split('T')[0]
        : null;
    const salesRank = item.salesRanks?.find(sr => sr.marketplaceId === marketplaceId);
    // WARNING: Amazon gives only one display group rank per item, so the first one is the root category BSR.
    const displayGroupRank = salesRank?.displayGroupRanks?.[0];

    let rootCategoryId: number | null = null;
    let rootCategoryBsr: number | null = null;

    if (displayGroupRank?.rank && displayGroupRank?.title) {
        const categoryId = getRootCategoryId(displayGroupRank.title);
        if (categoryId !== undefined) {
            rootCategoryId = categoryId;
            rootCategoryBsr = displayGroupRank.rank;
        }
    }

    const imageGroup = item.images?.find(img => img.marketplaceId === marketplaceId);
    const mainImage =
        imageGroup?.images?.find(img => img.variant === VariantSchema.enum.MAIN) ??
        imageGroup?.images?.[0];
    const thumbnailUrl = mainImage?.link ?? null;

    const summary = item.summaries?.find(s => s.marketplaceId === marketplaceId);
    const title = summary?.itemName || null;
    const brand = summary?.brand || summary?.brandName || null;

    const productInfo: SpApiProduct = {
        asin,
        ...readVariationFamily(item, marketplaceId),
        marketplaceId,
        dateFirstAvailable,
        title,
        brand,
        isMerchListing: merch.isMerchListing,
        bullet1: merch.bullet1,
        bullet2: merch.bullet2,
        rootCategoryId,
        rootCategoryBsr,
        thumbnailUrl,
        keepa: null,
        fetchedAt,
    };
    return productInfo;
};

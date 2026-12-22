export const keepaHistoryMetricKeys = [
    'bsrMain',
    'bsrCategory',
    'priceAmazon',
    'priceNew',
    'priceNewFba',
    'priceList',
] as const;

export type KeepaHistoryMetricKey = (typeof keepaHistoryMetricKeys)[number];

export const keepaHistoryMetricColumns: Record<KeepaHistoryMetricKey, string> = {
    bsrMain: 'bsr_main',
    bsrCategory: 'bsr_category',
    priceAmazon: 'price_amazon',
    priceNew: 'price_new',
    priceNewFba: 'price_new_fba',
    priceList: 'price_list',
};

export const KEEPA_MAIN_CATEGORY_ID = -1;

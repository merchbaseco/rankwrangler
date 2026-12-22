// WARNING: Merch classification reads identifiers, productTypes and package size; dropping one changes verdicts.
export const CATALOG_INCLUDED_DATA = [
    'summaries',
    'salesRanks',
    'attributes',
    'identifiers',
    'images',
    'relationships',
    'productTypes',
] as const;

import { describe, expect, it, mock } from 'bun:test';
import { getBasicProductReadModels } from './basic-product-read-model';

describe('basic Product read model', () => {
    it('returns fixed-shape results and preserves known data for deleted listings', async () => {
        const availableIdentity = {
            marketplaceId: 'ATVPDKIKX0DER',
            asin: 'B000000001',
        };
        const unavailableIdentity = {
            marketplaceId: 'ATVPDKIKX0DER',
            asin: 'B000000002',
        };
        const getProducts = mock(() =>
            Promise.resolve([
                {
                    identity: availableIdentity,
                    amazonListingStatus: 'active' as const,
                    product: {
                        title: 'Garden shirt',
                        amazonListingStatus: 'active' as const,
                        dateFirstAvailable: '2024-01-01T00:00:00.000Z',
                        rootCategoryId: 7141123011,
                        rootCategoryDisplayName: 'Clothing, Shoes & Jewelry',
                        rootCategoryBsr: 90_000,
                        keepa: { currentRootCategoryBsr: 54_321 },
                        thumbnail: {
                            status: 'available' as const,
                            url: 'https://example.com/garden.jpg',
                        },
                    },
                },
                {
                    identity: unavailableIdentity,
                    amazonListingStatus: 'active' as const,
                    product: {
                        title: 'Archived shirt',
                        amazonListingStatus: 'deleted' as const,
                        dateFirstAvailable: null,
                        rootCategoryId: null,
                        rootCategoryDisplayName: null,
                        rootCategoryBsr: 1_200_000,
                        keepa: null,
                        thumbnail: {
                            status: 'available' as const,
                            url: 'https://example.com/archived.jpg',
                        },
                    },
                },
            ])
        );

        const result = await getBasicProductReadModels(
            { products: [availableIdentity, unavailableIdentity] },
            { getProducts } as never
        );

        expect(result).toEqual([
            {
                ...availableIdentity,
                title: 'Garden shirt',
                amazonListingStatus: 'active',
                imageUrl: 'https://example.com/garden.jpg',
                firstAvailableAt: '2024-01-01T00:00:00.000Z',
                category: { id: 7141123011, name: 'Clothing, Shoes & Jewelry' },
                salesRank: 54_321,
            },
            {
                ...unavailableIdentity,
                title: 'Archived shirt',
                amazonListingStatus: 'deleted',
                imageUrl: 'https://example.com/archived.jpg',
                firstAvailableAt: null,
                category: null,
                salesRank: 1_200_000,
            },
        ]);
        expect(getProducts).toHaveBeenCalledWith({
            products: [availableIdentity, unavailableIdentity],
            fetchPolicy: 'last-known',
            pendingAfterMs: 5000,
            signal: undefined,
        });
    });

    it('uses a null title and image when Amazon never returned listing data', async () => {
        const identity = {
            marketplaceId: 'ATVPDKIKX0DER',
            asin: 'B000000003',
        };
        const getProducts = mock(() =>
            Promise.resolve([
                {
                    identity,
                    amazonListingStatus: 'deleted' as const,
                    product: null,
                },
            ])
        );

        const result = await getBasicProductReadModels({ products: [identity] }, {
            getProducts,
        } as never);

        expect(result).toEqual([
            {
                ...identity,
                title: null,
                imageUrl: null,
                amazonListingStatus: 'deleted',
                firstAvailableAt: null,
                category: null,
                salesRank: null,
            },
        ]);
    });

    it('answers a Product still resolving as pending with no fields', async () => {
        const identity = { marketplaceId: 'ATVPDKIKX0DER', asin: 'B000000004' };
        const getProducts = mock(() =>
            Promise.resolve([{ identity, amazonListingStatus: 'pending' as const, product: null }])
        );

        const result = await getBasicProductReadModels({ products: [identity] }, {
            getProducts,
        } as never);

        expect(result).toEqual([
            {
                ...identity,
                title: null,
                imageUrl: null,
                amazonListingStatus: 'pending',
                firstAvailableAt: null,
                category: null,
                salesRank: null,
            },
        ]);
        expect(getProducts).toHaveBeenCalledWith(
            expect.objectContaining({ fetchPolicy: 'last-known', pendingAfterMs: 5000 })
        );
    });

    it('serializes exactly the basic fields in a fixed order', async () => {
        const identity = { marketplaceId: 'ATVPDKIKX0DER', asin: 'B000000006' };
        const getProducts = mock(() =>
            Promise.resolve([
                {
                    identity,
                    amazonListingStatus: 'active' as const,
                    product: {
                        title: 'Garden shirt',
                        amazonListingStatus: 'active' as const,
                        thumbnail: { status: 'available' as const, url: 'https://x.test/a.jpg' },
                    },
                },
            ])
        );

        const result = await getBasicProductReadModels({ products: [identity] }, {
            getProducts,
        } as never);

        expect(JSON.stringify(result)).toBe(
            '[{"marketplaceId":"ATVPDKIKX0DER","asin":"B000000006","title":"Garden shirt",' +
                '"imageUrl":"https://x.test/a.jpg",' +
                '"amazonListingStatus":"active","firstAvailableAt":null,"category":null,' +
                '"salesRank":null}]'
        );
    });
});

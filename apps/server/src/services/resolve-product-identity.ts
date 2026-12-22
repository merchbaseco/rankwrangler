import { db } from '@/db/index';
import { familyIdentityKey, resolveFamilyIdentities } from '@/db/product/product-family';

export const resolveProductIdentity = async <T extends { marketplaceId: string; asin: string }>(
    input: T
): Promise<T> => {
    const identity = { marketplaceId: input.marketplaceId, asin: input.asin.trim().toUpperCase() };
    const families = await resolveFamilyIdentities(db, [identity]);
    return { ...input, asin: families.get(familyIdentityKey(identity))?.asin ?? identity.asin };
};

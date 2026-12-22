import { matchesMerchPackageProfile, type PackageProfile } from '@/services/merch-package-profiles';
import { MERCH_TEMPLATE_BULLETS_BY_PRODUCT_TYPE } from '@/services/merch-template-bullets';

const MAX_SELLER_BULLETS_TO_PERSIST = 2;

export interface MerchListingEvidence {
    readonly bullets: readonly string[];
    readonly hasProductIdentifier: boolean;
    readonly packageProfile: PackageProfile | null;
    readonly catalogAttributes: MerchCatalogAttributes | null;
}

export interface MerchCatalogAttributes {
    readonly hasMerchListingAttributes: boolean;
    readonly hasSellerListingAttributes: boolean;
    readonly hasSupplierDeclarations: boolean;
    readonly isVariationParent: boolean;
    readonly isMerchProductType: boolean;
}

export interface MerchListingClassification {
    readonly isMerchListing: boolean;
    readonly bullet1: string | null;
    readonly bullet2: string | null;
}

export const classifyMerchListing = (
    evidence: MerchListingEvidence
): MerchListingClassification => {
    const bullets = dedupeAndNormalizeBullets(evidence.bullets);
    const isMerchListing =
        (bullets.some(isMerchTemplateBullet) &&
            evidence.catalogAttributes?.hasMerchListingAttributes !== false) ||
        showsMerchListingAttributes(evidence);
    const sellerBullets = isMerchListing
        ? bullets
              .filter(bullet => !isMerchTemplateBullet(bullet))
              .slice(0, MAX_SELLER_BULLETS_TO_PERSIST)
        : [];

    return {
        isMerchListing,
        bullet1: sellerBullets[0] ?? null,
        bullet2: sellerBullets[1] ?? null,
    };
};

export const findUnmatchedMerchPackage = (evidence: MerchListingEvidence) =>
    evidence.packageProfile !== null &&
    !matchesMerchPackageProfile(evidence.packageProfile) &&
    evidence.bullets.some(isMerchTemplateBullet)
        ? evidence.packageProfile
        : null;

const showsMerchListingAttributes = ({
    hasProductIdentifier,
    packageProfile,
    catalogAttributes,
}: MerchListingEvidence) =>
    catalogAttributes !== null &&
    !hasProductIdentifier &&
    catalogAttributes.isMerchProductType &&
    catalogAttributes.hasMerchListingAttributes &&
    !catalogAttributes.hasSellerListingAttributes &&
    (isMerchPackage(packageProfile) ||
        (!catalogAttributes.isVariationParent && !catalogAttributes.hasSupplierDeclarations));

const isMerchPackage = (packageProfile: PackageProfile | null) =>
    packageProfile !== null && matchesMerchPackageProfile(packageProfile);

const isMerchTemplateBullet = (bullet: string) => {
    return merchTemplateBulletSet.has(normalizeBulletForMatching(bullet));
};

const dedupeAndNormalizeBullets = (bulletPoints: readonly string[]) => {
    const normalizedByKey = new Map<string, string>();

    for (const bullet of bulletPoints) {
        const normalizedForStorage = bullet.replace(/\s+/g, ' ').trim();
        if (normalizedForStorage.length === 0) {
            continue;
        }

        const dedupeKey = normalizeBulletForMatching(normalizedForStorage);
        if (!normalizedByKey.has(dedupeKey)) {
            normalizedByKey.set(dedupeKey, normalizedForStorage);
        }
    }

    return [...normalizedByKey.values()];
};

const normalizeBulletForMatching = (bullet: string) => {
    return bullet
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
};

const merchTemplateBulletSet = new Set(
    Object.values(MERCH_TEMPLATE_BULLETS_BY_PRODUCT_TYPE)
        .flat()
        .map(bullet => normalizeBulletForMatching(bullet))
);

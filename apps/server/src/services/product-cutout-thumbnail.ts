import { createHash, randomUUID } from 'node:crypto';
import {
    CUTOUT_ERROR_RETRY_MS,
    type CutoutIdentity,
    claimCutoutGeneration,
    failCutoutGeneration,
    finishCutoutGeneration,
    getStoredCutout,
    isCurrentCutoutSource,
} from '@/db/product/product-cutout-thumbnail-store';
import type { ProductThumbnail } from '@/types';
import { createConcurrencyLimit } from './concurrency-limit';
import { createEventLogSafe } from './event-logs';
import { isAmazonImageUrl } from '@/utils/amazon-image-url';
import { createCutoutObject, getCutoutPublicUrl } from './product-cutout-thumbnail-media';
import { waitForProductEnrichment } from './product-enrichment-wait';

const POLL_MS = 250;
export const CUTOUT_GENERATION_CONCURRENCY = 6;
const generationSlots = createConcurrencyLimit(CUTOUT_GENERATION_CONCURRENCY);
export const CUTOUT_GENERATOR_VERSION = 'foreground-alpha-normalized-128:v3';

type CutoutRequest = CutoutIdentity & {
    sourceUrl: string;
    inputFingerprint: string;
};
type CutoutSource = CutoutIdentity & { thumbnail: ProductThumbnail };
type StoredCutout = NonNullable<Awaited<ReturnType<typeof getStoredCutout>>>;

const cutoutRetrievalKey = ({ marketplaceId, asin, inputFingerprint }: CutoutRequest) =>
    `product-cutout:${marketplaceId}:${asin}:${inputFingerprint}`;

export const getProductCutoutThumbnail = async ({
    signal,
    timeoutMs,
    ...source
}: CutoutSource & { signal?: AbortSignal; timeoutMs: number }): Promise<string | null> => {
    const request = prepareCutoutRequest(source);
    if (!request) {
        return null;
    }
    return await waitForProductEnrichment({
        key: cutoutRetrievalKey(request),
        signal,
        timeoutMs,
        label: 'Product Cutout',
        work: () => resolveCutout(request),
    });
};

const prepareCutoutRequest = ({
    marketplaceId,
    asin,
    thumbnail,
}: CutoutSource): CutoutRequest | null => {
    if (thumbnail.status !== 'available' || !isAmazonImageUrl(thumbnail.url)) {
        return null;
    }
    return {
        marketplaceId,
        asin,
        sourceUrl: thumbnail.url,
        inputFingerprint: getCutoutInputFingerprint(thumbnail.url),
    };
};

const readStoredCutout = (
    stored: StoredCutout | null,
    inputFingerprint: string
): { state: 'ready'; url: string | null } | { state: 'missing' } => {
    if (stored?.inputFingerprint !== inputFingerprint) {
        return { state: 'missing' };
    }
    if (stored.state === 'ready' && stored.objectKey) {
        return { state: 'ready', url: getCutoutPublicUrl(stored.objectKey) };
    }
    if (
        stored.state === 'error' &&
        Date.now() - stored.attemptedAt.getTime() < CUTOUT_ERROR_RETRY_MS
    ) {
        return { state: 'ready', url: null };
    }
    return { state: 'missing' };
};

export const getCutoutInputFingerprint = (sourceUrl: string) =>
    createHash('md5')
        .update(`${Buffer.byteLength(sourceUrl, 'utf8')}:${sourceUrl}${CUTOUT_GENERATOR_VERSION}`)
        .digest('hex');

export const getCutoutObjectKey = ({
    marketplaceId,
    asin,
    inputFingerprint,
}: CutoutIdentity & { inputFingerprint: string }) =>
    `cutouts/${encodeURIComponent(marketplaceId)}/${encodeURIComponent(asin)}/${inputFingerprint}.webp`;

const resolveCutout = async (request: CutoutRequest): Promise<string | null> => {
    const identity = { marketplaceId: request.marketplaceId, asin: request.asin };
    while (true) {
        if (!(await isCurrentCutoutSource({ ...identity, sourceUrl: request.sourceUrl }))) {
            return null;
        }
        const stored = readStoredCutout(await getStoredCutout(identity), request.inputFingerprint);
        if (stored.state === 'ready') {
            return stored.url;
        }
        // WARNING: Claim only after getting a slot, so time queued never burns the 45s claim lease.
        const result = await generationSlots.run(async () => {
            const claimId = randomUUID();
            const claimed = await claimCutoutGeneration({
                ...identity,
                inputFingerprint: request.inputFingerprint,
                claimId,
            });
            return claimed
                ? { claimed, url: await generateClaimedCutout(request, claimId) }
                : { claimed, url: null };
        });
        if (result.claimed) {
            return result.url;
        }
        await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
};

const generateClaimedCutout = async (
    request: CutoutRequest,
    claimId: string
): Promise<string | null> => {
    const { marketplaceId, asin, sourceUrl, inputFingerprint } = request;
    const identity = { marketplaceId, asin };
    const objectKey = getCutoutObjectKey(request);
    try {
        const bytes = await createCutoutObject({ sourceUrl, objectKey });
        const saved = await finishCutoutGeneration({ ...identity, claimId, sourceUrl, objectKey });
        if (!saved) {
            return null;
        }
        await createEventLogSafe({
            level: 'info',
            status: 'success',
            category: 'product',
            action: 'product.cutoutThumbnail.generate',
            primitiveType: 'product',
            message: `Generated cutout thumbnail for ${asin}.`,
            marketplaceId,
            asin,
            detailsJson: { bytes, inputFingerprint },
        });
        return getCutoutPublicUrl(objectKey);
    } catch (error) {
        await failCutoutGeneration({ ...identity, claimId });
        await createEventLogSafe({
            level: 'error',
            status: 'failed',
            category: 'product',
            action: 'product.cutoutThumbnail.generate',
            primitiveType: 'product',
            message: `Cutout thumbnail generation failed for ${asin}.`,
            marketplaceId,
            asin,
            detailsJson: { error: error instanceof Error ? error.message : 'Unknown error' },
        });
        return null;
    }
};

import { coordinateRetrieval, RetrievalRetryableError } from './retrieval-coordinator';

export const PRODUCT_ENRICHMENT_DEADLINE_MS = 20_000;

export const waitForProductEnrichment = async <T>({
    key,
    work,
    signal,
    timeoutMs,
    label,
}: {
    key: string;
    work: () => Promise<T>;
    signal?: AbortSignal;
    timeoutMs: number;
    label: string;
}): Promise<T | null> => {
    try {
        return await coordinateRetrieval({ key, work, signal, timeoutMs });
    } catch (error) {
        if (error instanceof RetrievalRetryableError) {
            if (error.reason === 'caller_detached') {
                throw error;
            }
            return null;
        }
        console.error(`[${label}] Enrichment unavailable for this response:`, error);
        return null;
    }
};

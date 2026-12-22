import type { SpApiLimiterOperationId } from './sp-api-rate-limiter';

// WARNING: Catalog only. Report calls refill about once a minute, so a long wait there is normal.
export const SP_API_CATALOG_QUEUE_WAIT_MS = 2 * 60 * 1000;

export class SpApiLimiterWaitError extends Error {
    readonly operationId: SpApiLimiterOperationId;
    readonly label: string;
    readonly maxQueueWaitMs: number;

    constructor({
        operationId,
        label,
        maxQueueWaitMs,
    }: {
        operationId: SpApiLimiterOperationId;
        label: string;
        maxQueueWaitMs: number;
    }) {
        super(
            `[SP-API] ${label} limiter (${operationId}) did not start a queued call within ${maxQueueWaitMs}ms; the limiter may be wedged.`
        );
        this.name = 'SpApiLimiterWaitError';
        this.operationId = operationId;
        this.label = label;
        this.maxQueueWaitMs = maxQueueWaitMs;
    }
}

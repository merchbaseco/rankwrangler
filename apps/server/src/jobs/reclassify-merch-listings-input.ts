import { z } from 'zod';

export const RECLASSIFY_MERCH_LISTINGS_JOB = 'reclassify-merch-listings';

export const reclassifyMerchListingsInput = z.object({
    afterAsin: z.string(),
    dryRun: z.boolean(),
    remaining: z.number().int().positive().nullable(),
    checked: z.number().int().nonnegative(),
    transitions: z.record(z.string(), z.number().int().nonnegative()),
});

export type ReclassifyMerchListingsInput = z.infer<typeof reclassifyMerchListingsInput>;

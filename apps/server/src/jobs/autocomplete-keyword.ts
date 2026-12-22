import { z } from 'zod';
import { autocompleteGate } from '@/db/provider-gates';
import { expandKeywordAutocomplete } from '@/services/keyword-autocomplete';
import { expandPrefixAutocomplete } from '@/services/keyword-prefix-autocomplete';
import { defineJob } from './job-router';
import { keywordQueueOptions, keywordQueues } from './keyword-job-queues';

export const autocompleteKeywordJob = defineJob(keywordQueues.autocomplete, {
    persistSuccess: 'didWork',
    startupSummary:
        'one Amazon autocomplete call per tracked seed or prefix, gated by autocomplete spacing',
})
    .input(
        z.union([
            z.object({ queryId: z.string().uuid() }),
            z.object({ prefixId: z.string().uuid() }),
        ])
    )
    .queue(keywordQueueOptions)
    .gate(autocompleteGate)
    .work(async job => {
        const result =
            'prefixId' in job.data
                ? await expandPrefixAutocomplete(job.data.prefixId)
                : await expandKeywordAutocomplete(job.data.queryId);
        return {
            ...result,
            followup: result.kind === 'deferred' ? { at: result.nextWakeAt } : null,
        };
    });

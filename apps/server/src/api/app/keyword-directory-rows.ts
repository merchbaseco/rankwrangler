import { z } from 'zod';
import { appKeywordDirectoryInput, keywordDirectoryView } from '@/api/keyword-directory-input';
import { appProcedure } from '@/api/trpc';
import { readKeywordDirectoryWithDetail } from '@/db/keyword-directory';

export const keywordDirectoryRows = appProcedure
    .input(
        z.object({
            terms: z.array(z.string().min(1).max(200)).min(1).max(100),
            view: keywordDirectoryView,
        })
    )
    .query(async ({ input }) => {
        const empty = appKeywordDirectoryInput.parse({});
        return (await readKeywordDirectoryWithDetail(empty, input)).items;
    });

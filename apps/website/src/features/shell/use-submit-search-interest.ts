import { useCallback } from 'react';
import { api } from '@/lib/trpc';

const asinPattern = /^B0[A-Z0-9]{8}$/iu;

export const useSubmitSearchInterest = () => {
    const { mutate } = api.api.app.keywordTrack.useMutation({
        onError: error => console.error('Recording the searched keyword failed', error),
    });
    return useCallback(
        (value: string) => {
            const term = value.trim();
            if (term && !asinPattern.test(term)) {
                mutate({ term });
            }
        },
        [mutate]
    );
};

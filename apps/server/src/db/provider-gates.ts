import { eq } from 'drizzle-orm';
import { isAutocompleteRelayConfigured } from '@/services/keyword-autocomplete-provider';
import { isAutomaticSyncPaused } from './automatic-sync';
import { db } from './index';
import { autocompleteReadyAt } from './keyword-autocomplete-capacity';
import { keywordProviderCapacity } from './keyword-autocomplete-schema';

export type ProviderGate = (now?: Date) => Promise<Date | null>;

export const alwaysOpenGate: ProviderGate = async (now = new Date()) => now;

export const syncRunningGate: ProviderGate = async (now = new Date()) =>
    (await isAutomaticSyncPaused()) ? null : now;

export const autocompleteGate: ProviderGate = async (now = new Date()) => {
    if (!isAutocompleteRelayConfigured() || (await isAutomaticSyncPaused())) return null;
    const [row] = await db
        .select()
        .from(keywordProviderCapacity)
        .where(eq(keywordProviderCapacity.provider, 'autocomplete'));
    return autocompleteReadyAt(row, now);
};

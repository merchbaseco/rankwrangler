export type DiscoverySource =
    | 'interest'
    | 'brandAnalytics'
    // WARNING: No longer produced, but keywords from the retired Ads mining still carry adsRecommendation.
    | 'adsRecommendation'
    | 'autocomplete'
    | 'prefixAutocomplete'
    | 'legacy';

export type DiscoveryScope =
    | { kind: 'keyword'; term: string }
    | { kind: 'brand'; term: 'shirt'; brandName: string };

export class SyncPausedError extends Error {
    constructor() {
        super('Automatic sync is paused');
        this.name = 'SyncPausedError';
    }
}

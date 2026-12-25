import {
    researchDiscoveryScopes,
    normalizeDiscoveryKeyword,
} from '@/services/discovery-candidate-policy';
import { recordDiscoveryCandidates } from './discovery-candidates';
import { discoveryTargets } from './discovery-target-schema';
import { and, desc, eq } from 'drizzle-orm';
import { keywordExplorationPasses } from './keyword-collection-schema';
import type { ProductSearchInput } from '@/api/product-search-input';
import { catalogQueries } from './catalog-search-schema';
import { db, runBackground } from './index';
import { createSwrCache } from '@/utils/swr-cache';

const recentInterest = createSwrCache<void>({ freshMs: 60_000, staleMs: 0, maxEntries: 500 });

export const recordProductSearchInterest = async (
    input: ProductSearchInput,
    background = false
) => {
    if (!input.term || input.marketplaceId !== 'ATVPDKIKX0DER') {
        return null;
    }
    const displayTerm = normalizeDiscoveryKeyword(input.term);
    const scopes = researchDiscoveryScopes(displayTerm);
    if (!scopes.length) return null;
    const normalized = displayTerm.toLowerCase();
    const write = () => writeInterest(displayTerm, scopes);
    if (background) {
        runBackground(() => recentInterest(normalized, write)).catch(error =>
            console.error('[Product Search] Failed to record interest', error)
        );
    } else {
        await write();
    }
    const [observation] = await db
        .select({
            headCheckedAt: catalogQueries.latestSuccessfulRunAt,
            pass: keywordExplorationPasses,
        })
        .from(catalogQueries)
        .leftJoin(
            discoveryTargets,
            and(
                eq(discoveryTargets.queryId, catalogQueries.id),
                eq(discoveryTargets.kind, 'keyword')
            )
        )
        .leftJoin(
            keywordExplorationPasses,
            eq(keywordExplorationPasses.targetId, discoveryTargets.id)
        )
        .where(
            and(
                eq(catalogQueries.source, 'keepa'),
                eq(catalogQueries.marketplaceId, input.marketplaceId),
                eq(catalogQueries.normalizedTerm, normalized)
            )
        )
        .orderBy(desc(keywordExplorationPasses.createdAt))
        .limit(1);
    const pass = observation?.pass;
    return {
        keyword: displayTerm,
        headCheckedAt: observation?.headCheckedAt?.toISOString() ?? null,
        exploration: pass
            ? {
                  source: 'spapi' as const,
                  pages: pass.contiguousPages,
                  observedAt: pass.oldestPageAt?.toISOString() ?? null,
                  budgetLimited: pass.stopReason === 'budget',
              }
            : null,
    };
};

const writeInterest = async (
    displayTerm: string,
    scopes: ReturnType<typeof researchDiscoveryScopes>
) => {
    const now = new Date();
    await db.transaction(async tx => {
        const [query] = await tx
            .insert(catalogQueries)
            .values({
                source: 'keepa',
                marketplaceId: 'ATVPDKIKX0DER',
                normalizedTerm: displayTerm.toLowerCase(),
                displayTerm,
                lastRequestedAt: now,
            })
            .onConflictDoUpdate({
                target: [
                    catalogQueries.source,
                    catalogQueries.marketplaceId,
                    catalogQueries.normalizedTerm,
                ],
                set: { lastRequestedAt: now, displayTerm, updatedAt: now },
            })
            .returning({
                id: catalogQueries.id,
            });
        await recordDiscoveryCandidates(
            tx,
            scopes.map(scope => ({
                scope,
                evidence: {
                    kind: 'interest',
                    sourceKey:
                        scope.term.toLowerCase() === displayTerm.toLowerCase()
                            ? 'request'
                            : `related:${query.id}`,
                    observedAt: now,
                },
            }))
        );
    });
};

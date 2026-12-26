import { type SQLWrapper, sql } from 'drizzle-orm';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { curveMedianSales, type SalesCurveShape } from '@/services/sales-curve-fit';

interface RankingFields {
    rootCategoryBsr: SQLWrapper;
    keepaBsrAverage30: SQLWrapper;
    keepaMonthlySold: SQLWrapper;
}

const rank = (p: RankingFields) => sql`coalesce(${p.rootCategoryBsr},${p.keepaBsrAverage30})`;
export const topTitles = (p: RankingFields) =>
    sql`(${rank(p)} < 50000 or ${p.keepaMonthlySold} >= 500)`;
export const salesTitles = (p: RankingFields) =>
    sql`(${rank(p)} < 1000000 or ${p.keepaMonthlySold} is not null)`;

export const searchTiers = (input: StoredProductSearchInput, curve: SalesCurveShape | null) => {
    if (!input.term || /^B0[a-z0-9]{8}$/i.test(input.term)) return [];
    if (input.sort === 'salesRankAsc') {
        // WARNING: combine the partial title index with the raw BSR index. A badge or average rank cannot win this sort.
        const first = (p: RankingFields) =>
            sql`(${salesTitles(p)} and ${p.rootCategoryBsr} < 100000)`;
        const ranked = (where: typeof salesTitles, limit: number) => ({
            where,
            complete: (value: string | null) => value !== null && Number(value) < limit,
        });
        return [ranked(first, 100_000), ranked(salesTitles, 1_000_000)];
    }
    if (input.sort !== 'estimatedMonthlySalesDesc') return [];
    if (
        curve &&
        (curve.headSlope > 0 ||
            curve.tailSlope > 0 ||
            curve.logSalesAtKnots[0] < curve.logSalesAtKnots[1])
    )
        return [];
    // WARNING: a tied score can lose the UUID tiebreaker to an omitted listing. Only a strict win certifies the page.
    const tier = (where: typeof topTitles, rankLimit: number, badgeLimit: number) => {
        const ceiling = Math.max(
            badgeLimit,
            curve ? Math.max(1, Math.ceil(curveMedianSales(curve, rankLimit))) : 0
        );
        return {
            where,
            complete: (value: string | null) => value !== null && Number(value) > ceiling,
        };
    };
    return [tier(topTitles, 50_000, 499), tier(salesTitles, 1_000_000, 0)];
};

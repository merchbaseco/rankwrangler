import { sql } from 'drizzle-orm';
import {
    discoveryLimit,
    keywordDiscoveryLimit,
} from '@/services/providers/keepa/keepa-capacity-policy';
import type { KeepaCapacityOperation } from '@/services/providers/keepa/keepa-capacity-types';
import type { db } from './index';
import { measuredKeepaCost } from './keepa-measured-costs';

const hourAgo = sql`timezone('UTC',now())-interval '60 minutes'`;
const dayAgo = sql`timezone('UTC',now())-interval '24 hours'`;

export const interactivePending = sql`work_class='interactive' and settled_at is null
    and created_at>timezone('UTC',now())-interval '5 minutes'`;

export const readKeepaReservationFacts = async (
    tx: Pick<typeof db, 'execute'>,
    attempt: { operation: KeepaCapacityOperation; keywordId: string | null }
) => {
    const [row] = await tx.execute<{
        product_cost: number | null;
        head_cost: number | null;
        reserved: number;
        keyword_tokens: number;
        next_keyword_release: string | null;
        next_discovery_release: string | null;
        discoveries: number;
        keyword_discoveries: number;
        interactive_operation_attempts: number;
        interactive_waiting: boolean;
    }>(sql`
        select ${measuredKeepaCost('product')} product_cost, ${measuredKeepaCost('search')} head_cost,
            (select coalesce(sum(reserved_tokens),0)::float8 from keepa_capacity_attempts
                where reserved_at>${hourAgo} and actual_tokens is null) reserved,
            coalesce(sum(coalesce(actual_tokens,reserved_tokens)),0)::float8 keyword_tokens,
            (min(reserved_at) filter (where coalesce(actual_tokens,reserved_tokens)>0)
                + interval '24 hours')::text next_keyword_release,
            count(*) filter (where work_class='discovery')::integer discoveries,
            count(*) filter (where work_class='discovery' and keyword_id=${attempt.keywordId})::integer keyword_discoveries,
            (greatest(
                case when count(*) filter (where work_class='discovery') >= ${discoveryLimit}
                    then min(reserved_at) filter (where work_class='discovery') end,
                case when count(*) filter (where work_class='discovery' and keyword_id=${attempt.keywordId}) >= ${keywordDiscoveryLimit}
                    then min(reserved_at) filter (where work_class='discovery' and keyword_id=${attempt.keywordId}) end
            ) + interval '24 hours')::text next_discovery_release,
            (select count(*)::integer from keepa_capacity_attempts
                where work_class='interactive' and reserved_at>${dayAgo}
                    and operation=${attempt.operation}) interactive_operation_attempts,
            exists (select 1 from keepa_capacity_attempts where ${interactivePending}) interactive_waiting
        from keepa_capacity_attempts
        where work_class in ('head','discovery') and reserved_at>${dayAgo}
    `);
    return {
        productCost: row.product_cost,
        headCost: row.head_cost,
        reservedCost: row.reserved,
        keywordTokens: row.keyword_tokens,
        nextKeywordRelease: row.next_keyword_release
            ? new Date(row.next_keyword_release + 'Z')
            : undefined,
        nextDiscoveryRelease: row.next_discovery_release
            ? new Date(row.next_discovery_release + 'Z')
            : undefined,
        discoveryRequests: row.discoveries,
        keywordDiscoveryRequests: row.keyword_discoveries,
        interactiveOperationAttempts: row.interactive_operation_attempts,
        interactiveWaiting: row.interactive_waiting,
    };
};

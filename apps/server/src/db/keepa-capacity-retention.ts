import { asc, inArray, lte } from 'drizzle-orm';
import { db } from './index';
import { keepaCapacityAttempts } from './keepa-capacity-schema';

export const deleteExpiredKeepaCapacityAttempts = async ({
    before,
    batchSize,
}: {
    before: Date;
    batchSize: number;
}) => {
    const rows = await db
        .select({ id: keepaCapacityAttempts.id })
        .from(keepaCapacityAttempts)
        .where(lte(keepaCapacityAttempts.createdAt, before))
        .orderBy(asc(keepaCapacityAttempts.createdAt))
        .limit(batchSize);
    if (rows.length === 0) {
        return 0;
    }
    await db.delete(keepaCapacityAttempts).where(
        inArray(
            keepaCapacityAttempts.id,
            rows.map(row => row.id)
        )
    );
    return rows.length;
};

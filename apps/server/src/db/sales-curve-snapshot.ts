import { and, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { ACCURACY_RANGE_EDGES } from '@/services/sales-curve-report';
import { db } from './index';
import { jobExecutions } from './ops-schema';

export const US_CURVE_JOB = 'fit-us-sales-curve';
const pair = z.tuple([z.number(), z.number()]);
const snapshot = z.object({
    fittedAt: z.iso.datetime(),
    products: z.number(),
    badged: z.number(),
    curve: z.object({
        knots: pair,
        logSalesAtKnots: pair,
        headSlope: z.number(),
        tailSlope: z.number(),
        sigma: z.number(),
        missing: z.number(),
    }),
    report: z.object({
        evidence: z.array(
            z.object({ bsr: z.number(), products: z.number(), typicalSales: z.number() })
        ),
        ranges: z.array(
            z.object({
                min: z.literal(ACCURACY_RANGE_EDGES),
                max: z.literal(ACCURACY_RANGE_EDGES),
                products: z.number(),
                badged: z.number(),
                expectedShare: z.number(),
            })
        ),
    }),
});

export const readSavedSalesCurve = async (since: Date) => {
    const [row] = await db
        .select({ output: jobExecutions.output })
        .from(jobExecutions)
        .where(
            and(
                eq(jobExecutions.jobName, US_CURVE_JOB),
                eq(jobExecutions.status, 'success'),
                gt(jobExecutions.startedAt, since)
            )
        )
        .orderBy(desc(jobExecutions.startedAt))
        .limit(1);
    return snapshot.safeParse(row?.output).data;
};

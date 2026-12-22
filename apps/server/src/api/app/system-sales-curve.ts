import { adminProcedure } from '@/api/trpc';
import { readSalesCurveFit } from '@/services/sales-curve';

export const systemSalesCurve = adminProcedure.query(() => readSalesCurveFit());

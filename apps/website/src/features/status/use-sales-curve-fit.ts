import { api, type RouterOutputs } from '@/lib/trpc';

export type SalesCurveFit = RouterOutputs['api']['app']['system']['salesCurve'];
export type SalesCurveReport = NonNullable<SalesCurveFit['report']>;

export const useSalesCurveFit = () =>
    api.api.app.system.salesCurve.useQuery(undefined, {
        refetchOnWindowFocus: false,
        staleTime: 10 * 60_000,
    });

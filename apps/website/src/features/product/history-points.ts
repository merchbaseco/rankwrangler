import type { RouterOutputs } from '@/lib/trpc';

type HistoryRead = RouterOutputs['api']['app']['getProductHistory'];

export const historyPoints = (read: HistoryRead | undefined) =>
    read && 'points' in read ? read.points : [];

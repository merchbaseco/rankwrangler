import { adminProcedure } from '@/api/trpc';
import { getSystemStatus } from '@/services/system-status';

export const systemStatus = adminProcedure.query(() => getSystemStatus());

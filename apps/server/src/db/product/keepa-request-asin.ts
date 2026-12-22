import { sql } from 'drizzle-orm';
import { products } from '@/db/product-schema';

export const keepaRequestAsin = sql<string>`coalesce(${products.representativeAsin}, ${products.asin})`;

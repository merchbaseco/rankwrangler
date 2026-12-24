import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpLink } from '@trpc/client';
import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { api } from '@/lib/trpc';
import { type ShelfProduct, TopTenShelf } from './top-ten-shelf';

describe('TopTenShelf', () => {
    it('lets Tab reach every product on the shelf', () => {
        const shelf = Array.from({ length: 10 }, (_, index) => ({
            asin: `B00000000${index}`,
            salesRank: 1000 * (index + 1),
            shortName: `Shirt ${index + 1}`,
        }));
        const links = renderShelf(shelf).match(/<a [^>]*>/g) ?? [];
        expect(links).toHaveLength(10);
        expect(links.filter(link => /tabindex="-/i.test(link))).toEqual([]);
    });
});

const renderShelf = (shelf: readonly ShelfProduct[]) => {
    const queryClient = new QueryClient();
    const client = api.createClient({ links: [httpLink({ url: 'http://localhost/api' })] });
    return renderToStaticMarkup(
        <api.Provider client={client} queryClient={queryClient}>
            <QueryClientProvider client={queryClient}>
                <MemoryRouter>
                    <TopTenShelf keyword="cat shirt" shelf={shelf} />
                </MemoryRouter>
            </QueryClientProvider>
        </api.Provider>
    );
};

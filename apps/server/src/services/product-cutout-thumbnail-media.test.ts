import { expect, it } from 'bun:test';
import { env } from '@/config/env';
import { fetchCutoutTransform } from './product-cutout-thumbnail-media';

it('uses the public image host and surfaces Access redirects as transform failures', async () => {
    const source = 'https://m.media-amazon.com/images/I/example.jpg';
    const request = fetchCutoutTransform(source, async (input, options) => {
        const url = new URL(String(input));
        expect(url.origin).toBe(new URL(env.RANKWRANGLER_CUTOUT_PUBLIC_ORIGIN).origin);
        expect(url.pathname).toStartWith('/cdn-cgi/image/');
        expect(url.pathname).toEndWith('segment=foreground/' + source);
        expect(options?.redirect).toBe('manual');
        return new Response(null, { status: 302 });
    });
    await expect(request).rejects.toMatchObject({ status: 302 });
});

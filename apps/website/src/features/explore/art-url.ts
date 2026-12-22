const RENDITION_PX = { thumb: 160, large: 640 } as const;

export type ArtRendition = keyof typeof RENDITION_PX;

const AMAZON_IMAGE = /^\/images\/I\/([^/.]+)(?:\.[^/]*?)?\.(jpe?g|png|gif|webp)$/i;

export const artUrl = (src: string, rendition: ArtRendition) => {
    try {
        const url = new URL(src);
        const match = url.hostname === 'm.media-amazon.com' && AMAZON_IMAGE.exec(url.pathname);
        if (!match) return src;
        url.pathname = `/images/I/${match[1]}._SL${RENDITION_PX[rendition]}_.${match[2]}`;
        return url.toString();
    } catch {
        return src;
    }
};

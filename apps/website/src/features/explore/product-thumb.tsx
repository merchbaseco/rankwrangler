import { cn } from '@/lib/utils';
import { artUrl } from './art-url';

export const ProductThumb = ({
    alt = '',
    crop,
    isCutout = false,
    size = 'row',
    src,
}: {
    alt?: string;
    crop?: 'print' | 'garment';
    isCutout?: boolean;
    size?: 'row' | 'grid' | 'detail' | 'hero';
    src: string | null;
}) => {
    const resolvedCrop = crop ?? (size === 'row' ? 'print' : 'garment');
    const rendition = size === 'row' || size === 'grid' ? 'thumb' : 'large';
    const image = src ? (
        <img
            alt={alt}
            decoding="async"
            draggable={false}
            loading="lazy"
            src={artUrl(src, rendition)}
        />
    ) : null;
    return (
        <span
            className={cn(
                'product-thumb',
                `product-thumb--${size}`,
                resolvedCrop === 'print' &&
                    (isCutout ? 'product-thumb--print-cutout' : 'product-thumb--print')
            )}
        >
            {image && size === 'grid' && !isCutout ? (
                <span className="product-thumb__tile">{image}</span>
            ) : (
                image
            )}
        </span>
    );
};

export const productArtUrl = (product: {
    cutoutThumbnailUrl?: string | null;
    imageUrl?: string | null;
}) => product.cutoutThumbnailUrl ?? product.imageUrl ?? null;

export const hasCutoutArt = (product: { cutoutThumbnailUrl?: string | null }) =>
    Boolean(product.cutoutThumbnailUrl);

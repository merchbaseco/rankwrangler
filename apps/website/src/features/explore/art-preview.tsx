import type { ReactNode } from 'react';
import { CursorTooltip } from '@/components/ui/cursor-tooltip';
import { formatBsr } from '@rankwrangler/history-chart/bsr-format';
import { classifyBsr, tierClassName } from '@rankwrangler/history-chart/bsr-tier';
import { cn } from '@/lib/utils';
import { artUrl } from './art-url';

export const ArtPreview = ({
    children,
    name,
    salesRank,
    src,
}: {
    children: ReactNode;
    name: string;
    salesRank: number | null;
    src: string | null;
}) =>
    src ? (
        <CursorTooltip
            content={
                <span className="art-preview">
                    <span className="art-preview__art">
                        <img alt="" decoding="async" draggable={false} src={artUrl(src, 'large')} />
                    </span>
                    <span className="truncate font-sans font-semibold">{name}</span>
                    <span className={cn('tier-figure', tierClassName(classifyBsr(salesRank)))}>
                        <span aria-hidden className="tier-swatch" />
                        {formatBsr(salesRank)}
                    </span>
                </span>
            }
            triggerClassName="inline-flex"
        >
            {children}
        </CursorTooltip>
    ) : (
        children
    );

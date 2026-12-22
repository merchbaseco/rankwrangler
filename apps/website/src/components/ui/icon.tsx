import { HugeiconsIcon, type HugeiconsIconProps, type IconSvgElement } from '@hugeicons/react';

type IconProps = HugeiconsIconProps;

export type IconGlyph = IconSvgElement;

export const Icon = ({ 'aria-label': ariaLabel, ...props }: IconProps) => (
    <HugeiconsIcon aria-hidden={ariaLabel ? undefined : true} aria-label={ariaLabel} {...props} />
);

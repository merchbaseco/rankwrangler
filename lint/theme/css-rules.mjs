import { glyphChars, glyphHex } from '../rules/glyphs.mjs';

const cssGlyph = new RegExp(
    `content:\\s*["'][^"']*(?:[${glyphChars}]|\\\\0*(?:${glyphHex})(?![0-9a-f]))[^"']*["']`,
    'giu'
);
const literalColour = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/gi;
const layoutProperty =
    /^(?:(?:min-|max-)?width|max-height|flex(?:-[a-z]+)?|gap|margin(?:-[a-z]+)*|align-[a-z]+|justify-[a-z]+|white-space|overflow(?:-[a-z]+)?|position|top|bottom|inset(?:-[a-z]+)*|z-index|vertical-align|border(?:-[a-z]+)?-width)$/;

export const pxRadii = css =>
    declarations(css)
        .filter(d => /radius$/.test(d.property) && /\b\d+(?:\.\d+)?px\b/.test(d.value))
        .map(d => `${d.property}: ${d.value}`);

export const literalColours = css => withoutComments(css).match(literalColour) ?? [];

export const textGlyphs = css => withoutComments(css).match(cssGlyph) ?? [];

export const spacingRepoints = css =>
    declarations(css)
        .filter(d => d.property === '--spacing')
        .map(d => d.selector);

export const hiddenState = (css, blocks) => {
    const part = new RegExp(`\\.(?:${blocks.join('|')})__[a-z-]+`);
    return declarations(css)
        .filter(({ property, selector, value }) => {
            const statePart = /\[data-(?:disabled|selected)|__indicator/.test(selector);
            return (
                (part.test(selector) &&
                    ((property === 'display' && value === 'none') || property === 'visibility')) ||
                (statePart && (property === 'opacity' || property === 'visibility'))
            );
        })
        .map(d => `${d.selector} ${d.property}`);
};

export const herouiStyles = (css, blocks) => {
    const heroui = new RegExp(`\\.(?:${blocks.join('|')})(?:__[a-z-]+)?(?![\\w-])`);
    return declarations(css)
        .filter(d => heroui.test(d.selector) && !d.property.startsWith('--') && !isLayout(d))
        .map(d => `${d.selector} ${d.property}`);
};

function isLayout({ property, value }) {
    return (property === 'display' && value !== 'none') || layoutProperty.test(property);
}

function declarations(css) {
    return [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(
        ([, selector, body]) =>
            body
                .split(';')
                .map(part => part.split(':'))
                .filter(([property, ...value]) => property.trim() && value.length > 0)
                .map(([property, ...value]) => ({
                    property: property.trim(),
                    selector: selector.trim().replace(/\s+/g, ' ').replace(/ ?, ?/g, ', '),
                    value: value.join(':').trim(),
                }))
    );
}

function withoutComments(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

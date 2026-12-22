import { textVisitor } from './ast.mjs';
import { glyphChars, glyphHex } from './glyphs.mjs';

const iconGlyph = new RegExp(`[${glyphChars}]|\\\\u\\{?0*(?:${glyphHex})\\}?(?![0-9a-f])`, 'giu');

export const noTextGlyphs = {
    meta: {
        type: 'problem',
        messages: {
            textGlyph:
                '`{{glyph}}` is text standing in for an icon. Render a Hugeicons glyph through components/ui/icon.tsx.',
        },
    },
    create(context) {
        return textVisitor((node, text) => {
            for (const [glyph] of text.matchAll(iconGlyph)) {
                context.report({ data: { glyph }, messageId: 'textGlyph', node });
            }
        });
    },
};

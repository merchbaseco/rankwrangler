import { textVisitor } from './ast.mjs';

const pointerCursor = /(?<![\w-])cursor-pointer(?![\w-])/;
const offScaleTextSize =
    /(?<![\w-])text-(?:2xs|xs|lg|[2-9]?xl|\[(?:length:|[\d.]|calc\(|var\(--text)[^\]]*\]|\(length:[^)]*\))(?![\w-])/g;

export const classConventions = {
    meta: {
        type: 'problem',
        messages: {
            offScaleTextSize:
                '`{{className}}` is off the type scale in tokens.css. Use the body size, `text-sm`, or the class or HeroUI part that owns a larger size.',
            pointerCursor: 'Controls keep the arrow cursor. Remove `cursor-pointer`.',
        },
    },
    create(context) {
        return textVisitor((node, text) => {
            for (const [className] of text.matchAll(offScaleTextSize)) {
                context.report({ data: { className }, messageId: 'offScaleTextSize', node });
            }
            if (pointerCursor.test(text)) {
                context.report({ messageId: 'pointerCursor', node });
            }
        });
    },
};

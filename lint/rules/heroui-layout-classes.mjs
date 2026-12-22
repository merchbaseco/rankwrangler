import { classNameText, jsxName, jsxOwner } from './ast.mjs';

const appearance =
    /(?<![\w-])(?:rounded(?:-[\w[\]]+)?|h-(?!full|auto|fit|screen)[\w[\].]+|w-(?!full|auto|fit|screen|max|min)[\w[\].]+|bg-[\w[\]/.-]+|p[xytrbse]?-[\w[\].]+|font-[\w-]+|border(?:-[\w[\]/.-]+)?|text-(?:muted|foreground|accent|danger|success|warning|default|tier-[\w-]+))(?![\w-])/g;
const herouiPackage = /^@heroui(?:-pro)?\/react/;

export const herouiLayoutClasses = {
    meta: {
        type: 'problem',
        messages: {
            appearanceClass:
                '`{{className}}` restyles <{{name}}>. HeroUI components take layout classes only; use a variant, a token or a theme override.',
        },
    },
    create(context) {
        const imported = new Set();
        return {
            ImportDeclaration(node) {
                if (herouiPackage.test(node.source.value)) {
                    for (const specifier of node.specifiers) {
                        imported.add(specifier.local.name);
                    }
                }
            },
            JSXOpeningElement(node) {
                const owner = jsxOwner(node);
                if (!imported.has(owner) || owner === 'Skeleton') {
                    return;
                }
                for (const [className] of classNameText(node, context.sourceCode).matchAll(appearance)) {
                    context.report({
                        data: { className, name: jsxName(node) },
                        messageId: 'appearanceClass',
                        node,
                    });
                }
            },
        };
    },
};

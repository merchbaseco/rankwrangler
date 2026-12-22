import { jsxName } from './ast.mjs';

const layoutOwningParts = new Set([
    'AlertDialog.Footer',
    'AlertDialog.Header',
    'Card.Header',
    'Modal.Footer',
    'Modal.Header',
    'Widget.Header',
]);
const layoutElements = new Set(['div', 'section', 'span']);

export const herouiCompoundChildren = {
    meta: {
        type: 'problem',
        messages: {
            layoutChild:
                '<{{part}}> lays out its own children. Use its compound parts instead of a layout element.',
        },
    },
    create(context) {
        return {
            JSXElement(node) {
                const part = jsxName(node.openingElement);
                if (!layoutOwningParts.has(part)) {
                    return;
                }
                for (const child of node.children.flatMap(renderedElements)) {
                    if (layoutElements.has(jsxName(child.openingElement))) {
                        context.report({ data: { part }, messageId: 'layoutChild', node: child });
                    }
                }
            },
        };
    },
};

function renderedElements(node) {
    switch (node?.type) {
        case 'JSXElement':
            return [node];
        case 'JSXFragment':
            return node.children.flatMap(renderedElements);
        case 'JSXExpressionContainer':
            return renderedElements(node.expression);
        case 'ConditionalExpression':
            return [node.consequent, node.alternate].flatMap(renderedElements);
        case 'LogicalExpression':
            return [node.left, node.right].flatMap(renderedElements);
        default:
            return [];
    }
}

import { classNameText, jsxOwner } from './ast.mjs';

const spacingOwners = new Set([
    'AlertDialog',
    'Card',
    'Drawer',
    'ItemCard',
    'ItemCardGroup',
    'KPI',
    'KPIGroup',
    'Modal',
    'Sheet',
    'Widget',
]);
const cancelledSpacing = /(?<![\w-])(?:p|px|py|pt|pb|ps|pe|gap|m)-0(?![\w.\-/[])/;

export const herouiSpacingOverride = {
    meta: {
        type: 'problem',
        messages: {
            cancelledSpacing:
                "className cancels a HeroUI component's own spacing. Compose with its parts, or change the token.",
        },
    },
    create(context) {
        return {
            JSXOpeningElement(node) {
                if (
                    spacingOwners.has(jsxOwner(node)) &&
                    cancelledSpacing.test(classNameText(node, context.sourceCode))
                ) {
                    context.report({ messageId: 'cancelledSpacing', node });
                }
            },
        };
    },
};

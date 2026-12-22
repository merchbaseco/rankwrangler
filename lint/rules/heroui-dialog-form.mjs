import { jsxName } from './ast.mjs';

const dialogFooters = new Set(['AlertDialog.Footer', 'Drawer.Footer', 'Modal.Footer']);

export const herouiDialogForm = {
    meta: {
        type: 'problem',
        messages: {
            formWrapsDialog:
                'A Form here wraps the dialog parts and breaks their layout. Put the Form inside the Body part.',
        },
    },
    create(context) {
        const openForms = [];
        return {
            JSXElement(node) {
                const name = jsxName(node.openingElement);
                if (name === 'Form') {
                    openForms.push(node);
                } else if (dialogFooters.has(name) && openForms.length > 0) {
                    context.report({ messageId: 'formWrapsDialog', node });
                }
            },
            'JSXElement:exit'(node) {
                if (openForms.at(-1) === node) {
                    openForms.pop();
                }
            },
        };
    },
};

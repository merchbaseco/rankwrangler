export function jsxName(opening) {
    const { name } = opening;
    if (name.type === 'JSXIdentifier') {
        return name.name;
    }
    if (name.type === 'JSXMemberExpression' && name.object.type === 'JSXIdentifier') {
        return `${name.object.name}.${name.property.name}`;
    }
    return null;
}

export function jsxOwner(opening) {
    return jsxName(opening)?.split('.')[0] ?? null;
}

export function classNameText(opening, sourceCode) {
    const attribute = opening.attributes.find(
        entry => entry.type === 'JSXAttribute' && entry.name.name === 'className'
    );
    return attribute?.value ? sourceCode.getText(attribute.value) : '';
}

export function textVisitor(check) {
    return {
        JSXText: node => check(node, node.raw),
        Literal: node => typeof node.value === 'string' && check(node, node.raw),
        TemplateElement: node => check(node, node.value.raw),
    };
}

import { storedAnswerOwners } from '../stored-answer-owners.mjs';

const writeMethods = new Set(['insert', 'update', 'delete']);
const interpolation = '$' + '{}';
const rawSqlMethods = new Set(['raw', 'execute', 'unsafe']);

export const storedAnswerOwner = {
    meta: {
        type: 'problem',
        messages: {
            outsideOwner:
                '{{table}} feeds {{feeds}}. Write it from an owner module ({{owners}}) or call {{call}} in the same transaction and add the module to lint/stored-answer-owners.mjs.',
            staleOwner:
                'This file is listed as an owner of {{table}} but no longer mentions it. Remove it from lint/stored-answer-owners.mjs.',
        },
    },
    create(context) {
        const filename = context.filename.replaceAll('\\', '/');
        const owned = new Set(
            storedAnswerOwners.filter(entry =>
                entry.owners.some(owner => filename.endsWith(`/apps/server/src/${owner}`))
            )
        );
        const imported = new Map();
        const mentioned = new Set();
        const mention = isMentioned => {
            for (const entry of owned) {
                if (isMentioned(entry)) {
                    mentioned.add(entry);
                }
            }
        };
        const record = (entry, node) => {
            if (!owned.has(entry)) {
                context.report({
                    data: { ...entry, owners: entry.owners.join(', ') },
                    messageId: 'outsideOwner',
                    node,
                });
            }
        };
        const checkSql = (node, text) => {
            mention(entry => text.includes(entry.table));
            for (const { entry, patterns } of sqlRules) {
                if (patterns.some(pattern => pattern.test(text))) {
                    record(entry, node);
                }
            }
        };
        return {
            CallExpression(node) {
                const method = memberName(node.callee);
                if (!writeMethods.has(method) || node.arguments.length !== 1) {
                    return;
                }
                const [table] = node.arguments;
                const binding =
                    table.type === 'Identifier'
                        ? (imported.get(table.name) ?? table.name)
                        : memberName(table);
                const entry = storedAnswerOwners.find(owner => owner.binding === binding);
                if (entry && !(method === 'update' && setsOnlyOtherColumns(node, entry))) {
                    record(entry, node);
                }
            },
            Identifier(node) {
                mention(entry => entry.binding === node.name);
            },
            ImportSpecifier(node) {
                imported.set(node.local.name, node.imported.name);
            },
            Literal(node) {
                if (typeof node.value !== 'string') {
                    return;
                }
                mention(entry => node.value.includes(entry.table));
                if (isRawSqlArgument(node)) {
                    checkSql(node, node.value);
                }
            },
            TemplateLiteral(node) {
                checkSql(node, node.quasis.map(quasi => quasi.value.raw).join(interpolation));
            },
            'Program:exit'(node) {
                for (const entry of owned) {
                    if (!mentioned.has(entry)) {
                        context.report({ data: { table: entry.table }, messageId: 'staleOwner', node });
                    }
                }
            },
        };
    },
};

const statement = (verbs, table) =>
    `(?:^|\\n)(?:[^\\n-]|-[^\\n-])*?\\b(?:${verbs})\\s+(?:only\\s+)?(?:public\\s*\\.\\s*)?"?${table}\\b`;

const sqlRules = storedAnswerOwners.map(entry => ({
    entry,
    patterns: (entry.columns
        ? [
              statement('insert\\s+into|delete\\s+from', entry.table),
              `${statement('update', entry.table)}[^;]*?\\bset\\b[^;]*(?:${Object.values(entry.columns).join('|')}|\\$\\{)`,
          ]
        : [statement('insert\\s+into|update|delete\\s+from', entry.table)]
    ).map(source => new RegExp(source, 'i')),
}));

function memberName(node) {
    return node.type === 'MemberExpression' && !node.computed ? node.property.name : null;
}

function setsOnlyOtherColumns(update, { columns }) {
    const set = update.parent;
    if (!columns || memberName(set) !== 'set' || set.parent.type !== 'CallExpression') {
        return false;
    }
    const [values] = set.parent.arguments;
    const branches =
        values?.type === 'ConditionalExpression' ? [values.consequent, values.alternate] : [values];
    return branches.every(
        branch =>
            branch?.type === 'ObjectExpression' &&
            branch.properties.every(
                property =>
                    property.type === 'Property' &&
                    !property.computed &&
                    !((property.key.name ?? property.key.value) in columns)
            )
    );
}

function isRawSqlArgument(node) {
    for (let current = node.parent; current; current = current.parent) {
        if (current.type === 'CallExpression' && rawSqlMethods.has(memberName(current.callee))) {
            return true;
        }
    }
    return false;
}

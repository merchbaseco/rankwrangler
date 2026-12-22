import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { storedAnswerOwners } from '../stored-answer-owners.mjs';
import { testRule } from './case-tester.mjs';
import { storedAnswerOwner } from './stored-answer-owner.mjs';

const unrelated = '/repo/apps/server/src/db/unrelated-module.ts';

const invalid = (name, code, message) => ({
    code,
    errors: [{ message: new RegExp(message) }],
    filename: unrelated,
    name,
});
const valid = (name, code) => ({ code, filename: unrelated, name });

const writes = entry => `await tx.insert(${entry.binding}).values(rows);
    await tx.execute(sql\`delete from ${entry.table} where id=\${id}\`);`;

testRule('stored-answer-owner', storedAnswerOwner, {
    invalid: [
        invalid(
            'Drizzle update on a guarded table',
            `import { discoveryTargets } from './discovery-target-schema';
            await db.update(discoveryTargets).set({ enabled: false });`,
            'discovery_targets feeds'
        ),
        invalid(
            'Drizzle insert through a transaction',
            'await tx.insert(keywordProducts).values(rows);',
            'keyword_products feeds'
        ),
        invalid(
            'Drizzle delete on any receiver',
            'await transaction.delete(productFacets).where(where);',
            'product_facets feeds'
        ),
        invalid(
            'a namespace member',
            'await db.delete(schema.productHistorySeries);',
            'product_history_series feeds'
        ),
        invalid(
            'raw SQL update in a tagged template',
            'await tx.execute(sql`update discovery_targets set enabled=false where id=${id}`);',
            'discovery_targets feeds'
        ),
        invalid(
            'multi-line raw SQL insert',
            `await tx.execute(sql\`
                INSERT INTO
                    keyword_products (query_id, product_id)
                values (\${queryId}, \${productId})\`);`,
            'keyword_products feeds'
        ),
        invalid(
            'a CTE update of a quoted table',
            `await tx.execute(sql\`with data as (select 1)
                update "keyword_exploration_passes" p set claim_at=null from data\`);`,
            'keyword_exploration_passes feeds'
        ),
        invalid(
            'raw SQL delete in a sql.raw string',
            "const statement = sql.raw('delete from keyword_directory where true');",
            'keyword_directory feeds'
        ),
        invalid(
            'a Drizzle Product update of a guarded column',
            'await db.update(products).set({ isMerchListing: true }).where(where);',
            'products feeds'
        ),
        invalid(
            'a Drizzle Product update with a guarded column in one branch',
            'await db.update(products).set(ok ? { title } : { hasNiche: false });',
            'products feeds'
        ),
        invalid(
            'a Drizzle Product update whose columns cannot be read',
            'await db.update(products).set(patch).where(where);',
            'products feeds'
        ),
        invalid(
            'a Drizzle Product update that spreads',
            'await db.update(products).set({ ...patch, title });',
            'products feeds'
        ),
        invalid(
            'a Drizzle Product update with no set in the chain',
            'const query = db.update(products);',
            'products feeds'
        ),
        invalid(
            'a raw Product update of a guarded column',
            'await tx.execute(sql`update products set amazon_listing_status=${status}`);',
            'products feeds'
        ),
        invalid(
            'a Drizzle Product insert',
            'await db.insert(products).values(rows);',
            'products feeds'
        ),
        invalid(
            'a raw Product delete',
            'await tx.execute(sql`delete from products where id=${id}`);',
            'products feeds'
        ),
        invalid(
            'a table imported under another name',
            `import { keywordAutocomplete as expansion } from './keyword-autocomplete-schema';
            await db.update(expansion).set({ claimAt: null });`,
            'keyword_autocomplete feeds'
        ),
        ...storedAnswerOwners.map(entry => ({
            code: writes(entry),
            errors: 2,
            filename: unrelated,
            name: `${entry.table} outside its owners`,
        })),
        {
            code: 'export const nothing = 1;',
            errors: [{ messageId: 'staleOwner' }],
            filename: '/repo/apps/server/src/db/keyword-autocomplete-work.ts',
            name: 'an owner that no longer mentions its table',
        },
    ],
    valid: [
        valid(
            'an unrelated table',
            `await db.update(operations).set({ status: 'completed' });
            await db.execute(sql\`update operations set status='failed'\`);`
        ),
        valid(
            'reads of a guarded table',
            `await db.select().from(discoveryTargets).for('update');
            await db.execute(sql\`select 1 from discovery_targets for update of discovery_targets\`);`
        ),
        valid(
            'an upsert whose conflict clause updates',
            `await db.execute(sql\`insert into operations (id) values (1)
                on conflict (id) do update set id=excluded.id\`);`
        ),
        valid(
            'a Product update of columns no stored answer reads',
            `await db.update(products).set(ok ? { historyAdmissionState: 'admitted' } : { facetsState: 'error' });
            await db.update(products).set({ representativeAsin: sql\`coalesce(\${products.representativeAsin}, \${asin})\` });
            await tx.execute(sql\`update products set representative_asin=null where id=1\`);`
        ),
        valid(
            'a same-named local that is not the table',
            `const keywordProducts = new Map();
            keywordProducts.delete(key);`
        ),
        valid(
            'a commented-out statement',
            'await db.execute(sql`select 1 -- delete from keyword_directory\n`);'
        ),
        ...ownerFiles().map(owner => ({
            code: storedAnswerOwners
                .filter(entry => entry.owners.includes(owner))
                .map(writes)
                .join('\n'),
            filename: `/repo/apps/server/src/${owner}`,
            name: `the tables ${owner} owns`,
        })),
    ],
});

test('every owner module exists', () => {
    for (const owner of ownerFiles()) {
        assert.ok(existsSync(new URL(`../../apps/server/src/${owner}`, import.meta.url)), owner);
    }
});

function ownerFiles() {
    return [...new Set(storedAnswerOwners.flatMap(entry => entry.owners))];
}

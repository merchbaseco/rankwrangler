import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';

RuleTester.describe = describe;
RuleTester.it = it;

export function testRule(name, rule, cases) {
    new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } }).run(name, rule, cases);
}

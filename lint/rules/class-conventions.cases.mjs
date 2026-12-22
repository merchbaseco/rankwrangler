import { testRule } from './case-tester.mjs';
import { classConventions } from './class-conventions.mjs';

testRule('class-conventions', classConventions, {
    invalid: [
        { code: '<a className="cursor-pointer" />', errors: 1 },
        { code: '<a className="text-xs text-2xs text-lg text-xl text-3xl" />', errors: 5 },
        { code: "cn('text-[0.625rem]', 'text-[19px]', 'text-(length:--x)')", errors: 3 },
        { code: '<a className={`text-xl ${b}`} />', errors: 1 },
    ],
    valid: ['<a className="text-sm text-muted text-tier-fg text-[var(--ink)]" />'],
});

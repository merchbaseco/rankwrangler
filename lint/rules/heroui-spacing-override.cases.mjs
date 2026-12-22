import { testRule } from './case-tester.mjs';
import { herouiSpacingOverride } from './heroui-spacing-override.mjs';

testRule('heroui-spacing-override', herouiSpacingOverride, {
    invalid: [
        { code: '<Card className="p-0" />', errors: 1 },
        { code: '<Widget.Content className={`flex ${a} gap-0`} />', errors: 1 },
        { code: "<KPI className={cn('px-0', isOpen && 'flex')} />", errors: 1 },
    ],
    valid: ['<Card onPress={() => go()} className="gap-0.5" />', '<div className="p-0" />'],
});

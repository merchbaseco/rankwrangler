import { testRule } from './case-tester.mjs';
import { herouiLayoutClasses } from './heroui-layout-classes.mjs';

const chip = className =>
    `import { Chip } from '@heroui/react'; const a = <Chip className=${className} />;`;

testRule('heroui-layout-classes', herouiLayoutClasses, {
    invalid: [
        { code: chip('"rounded-xl"'), errors: 1 },
        { code: chip('"bg-accent px-2 font-mono border-b w-24"'), errors: 5 },
        { code: chip("{cn('flex', isOpen && { 'text-muted': true })}"), errors: 1 },
        {
            code: `import { Widget } from '@heroui-pro/react'; const a = <Widget.Header className="p-2" />;`,
            errors: 1,
        },
    ],
    valid: [
        chip('"flex min-w-0 flex-1 truncate w-full h-full"'),
        `import { Skeleton } from '@heroui/react'; const a = <Skeleton className="h-3 rounded-xl" />;`,
        `import { Chip } from './chip'; const a = <Chip className="rounded-xl" />;`,
        `import { Chip } from '@heroui/react'; const a = <div className="rounded-xl"><Chip /></div>;`,
    ],
});

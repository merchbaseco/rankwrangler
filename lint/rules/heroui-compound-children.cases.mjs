import { testRule } from './case-tester.mjs';
import { herouiCompoundChildren } from './heroui-compound-children.mjs';

testRule('heroui-compound-children', herouiCompoundChildren, {
    invalid: [
        { code: '<Widget.Header><div /></Widget.Header>', errors: 1 },
        {
            code: '<Card.Header><Card.Title>a</Card.Title>{x ? <span>b</span> : null}</Card.Header>',
            errors: 1,
        },
        { code: '<Modal.Footer>{isOpen && <><section /></>}</Modal.Footer>', errors: 1 },
    ],
    valid: [
        '<Card.Header><Card.Description><span>b</span></Card.Description></Card.Header>',
        "<Card.Header><Tooltip.Trigger<'span'> render={p => <span {...p} />}>a</Tooltip.Trigger></Card.Header>",
        '<Card.Content><div /></Card.Content>',
    ],
});

import { testRule } from './case-tester.mjs';
import { herouiDialogForm } from './heroui-dialog-form.mjs';

testRule('heroui-dialog-form', herouiDialogForm, {
    invalid: [
        {
            code: '<Form><Modal.Body /><Modal.Footer><Button /></Modal.Footer></Form>',
            errors: 1,
        },
    ],
    valid: [
        '<Modal.Dialog><Modal.Body><Form /></Modal.Body><Modal.Footer /></Modal.Dialog>',
        '<Form><Button /></Form>',
    ],
});

import { classConventions } from './rules/class-conventions.mjs';
import { herouiCompoundChildren } from './rules/heroui-compound-children.mjs';
import { herouiDialogForm } from './rules/heroui-dialog-form.mjs';
import { herouiLayoutClasses } from './rules/heroui-layout-classes.mjs';
import { herouiSpacingOverride } from './rules/heroui-spacing-override.mjs';
import { noTextGlyphs } from './rules/no-text-glyphs.mjs';
import { storedAnswerOwner } from './rules/stored-answer-owner.mjs';

export default {
    meta: { name: 'rankwrangler' },
    rules: {
        'class-conventions': classConventions,
        'heroui-compound-children': herouiCompoundChildren,
        'heroui-dialog-form': herouiDialogForm,
        'heroui-layout-classes': herouiLayoutClasses,
        'heroui-spacing-override': herouiSpacingOverride,
        'no-text-glyphs': noTextGlyphs,
        'stored-answer-owner': storedAnswerOwner,
    },
};

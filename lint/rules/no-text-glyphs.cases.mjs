import { testRule } from './case-tester.mjs';
import { noTextGlyphs } from './no-text-glyphs.mjs';

testRule('no-text-glyphs', noTextGlyphs, {
    invalid: [
        { code: '<span>▲ 12%</span>', errors: 1 },
        { code: '<KeyHint keyLabel="⏎">open</KeyHint>', errors: 1 },
        { code: "const sort = '↓';", errors: 1 },
        { code: String.raw`const caret = '\u25B8';`, errors: 1 },
        { code: String.raw`<span>{"\u{2193}"}</span>`, errors: 1 },
        { code: 'const label = `${name} →`;', errors: 1 },
    ],
    valid: ['/* j/k and ↑/↓ */ <span>Next</span>', String.raw`const ok = '\u00B7';`],
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    herouiStyles,
    hiddenState,
    literalColours,
    pxRadii,
    spacingRepoints,
    textGlyphs,
} from './css-rules.mjs';

const blocks = ['tabs', 'button'];
const hits = (check, css, expected) => assert.deepEqual([...check(css, blocks)], expected);

test('px radii', () => {
    hits(pxRadii, '.x { border-radius: 4px; }', ['border-radius: 4px']);
    hits(pxRadii, '.x { border-radius: var(--radius-mark); }', []);
});

test('literal colours', () => {
    hits(literalColours, '.x { color: #fff; background: rgb(0 0 0); }', ['#fff', 'rgb(']);
    hits(literalColours, '.x { color: color-mix(in oklab, red, blue); }', ['color-mix(']);
    hits(literalColours, '/* #fff */ .x { color: var(--muted); }', []);
});

test('text glyphs', () => {
    hits(textGlyphs, String.raw`.x::before { content: "\25B8 "; }`, [String.raw`content: "\25B8 "`]);
    hits(textGlyphs, '.x::before { content: ""; }', []);
});

test('--spacing scopes', () => {
    hits(spacingRepoints, '.x .y { --spacing: 1px; }', ['.x .y']);
    hits(spacingRepoints, '.x { gap: var(--spacing); }', []);
});

test('hidden HeroUI parts and states', () => {
    hits(hiddenState, '.tabs.x .tabs__indicator { display: none; }', [
        '.tabs.x .tabs__indicator display',
    ]);
    hits(hiddenState, '.tabs.x .tabs__indicator { visibility: hidden; }', [
        '.tabs.x .tabs__indicator visibility',
    ]);
    hits(hiddenState, '.tabs__tab[data-disabled="true"] { opacity: 1; }', [
        '.tabs__tab[data-disabled="true"] opacity',
    ]);
    hits(hiddenState, '.x[data-selected="true"] { visibility: visible; }', [
        '.x[data-selected="true"] visibility',
    ]);
    hits(hiddenState, '.my-thing__part { display: none; }', []);
});

test('HeroUI selectors set tokens and layout only', () => {
    hits(herouiStyles, '.tabs__tab { color: red; gap: 1px; --x: 1; }', ['.tabs__tab color']);
    hits(herouiStyles, '.pane .button { height: 20px; padding-inline: 5px; --button-fg: x; }', [
        '.pane .button height',
        '.pane .button padding-inline',
    ]);
    hits(herouiStyles, '.mine { color: red; } .button-like { color: red; }', []);
});

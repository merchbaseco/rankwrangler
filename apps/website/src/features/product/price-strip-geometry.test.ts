import { describe, expect, test } from 'bun:test';
import { priceSteps } from './price-steps';
import { priceStripGeometry } from './price-strip-geometry';

const plot = { bottom: 100, left: 0, right: 100, top: 0 };

describe('price strip geometry', () => {
    test('opens on the price in force and shades the sale', () => {
        const steps = priceSteps(
            [
                { at: 0, cents: 2000 },
                { at: 50, cents: 1600 },
                { at: 75, cents: 2000 },
            ],
            [{ at: 0, cents: 2000 }]
        );
        const geometry = priceStripGeometry(steps, {
            currencyCode: 'USD',
            plot,
            span: { end: 100, start: 25 },
        });
        if (!geometry) throw new Error('expected a strip');
        expect(geometry.line.startsWith('M0.0 ')).toBe(true);
        expect(geometry.sales).toHaveLength(1);
        const [sale] = geometry.sales;
        expect(sale?.x).toBeCloseTo(33.3, 1);
        expect(sale?.width).toBeCloseTo(33.3, 1);
        expect(geometry.list).toMatch(/^M33\.3 [\d.]+ H66\.7$/);
        expect(geometry.ticks.map(tick => tick.label)).toEqual(['$20.00', '$16.00']);
    });

    test('breaks the line where there is no offer and is empty without a price', () => {
        const steps = priceSteps(
            [
                { at: 0, cents: 2000 },
                { at: 40, cents: null },
                { at: 60, cents: 2000 },
            ],
            []
        );
        const geometry = priceStripGeometry(steps, {
            currencyCode: 'USD',
            plot,
            span: { end: 100, start: 0 },
        });
        expect(geometry?.line.match(/M/g)).toHaveLength(2);
        expect(geometry?.ticks).toHaveLength(1);
        expect(
            priceStripGeometry([], { currencyCode: 'USD', plot, span: { end: 100, start: 0 } })
        ).toBeNull();
    });
});

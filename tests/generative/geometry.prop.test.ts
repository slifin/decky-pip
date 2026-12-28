import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { intersectRectangles, Rectangle } from "../../src/geometry";

const positiveRectArb: fc.Arbitrary<Rectangle> = fc.record({
    x: fc.integer({ min: -2000, max: 4000 }),
    y: fc.integer({ min: -2000, max: 4000 }),
    width: fc.integer({ min: 1, max: 3000 }),
    height: fc.integer({ min: 1, max: 3000 }),
});

describe("intersectRectangles (generative / property-based)", () => {
    it("is idempotent: intersect([r, r]) equals r", () => {
        fc.assert(
            fc.property(positiveRectArb, (r) => {
                expect(intersectRectangles([r, r])).toEqual(r);
            }),
            { numRuns: 300 },
        );
    });

    it("is commutative: intersect([a, b]) equals intersect([b, a])", () => {
        fc.assert(
            fc.property(positiveRectArb, positiveRectArb, (a, b) => {
                expect(intersectRectangles([a, b])).toEqual(intersectRectangles([b, a]));
            }),
            { numRuns: 500 },
        );
    });

    it("is order-independent across arbitrary lists of rectangles", () => {
        fc.assert(
            fc.property(
                fc.array(positiveRectArb, { minLength: 1, maxLength: 6 }),
                (rects) => {
                    const forward = intersectRectangles(rects);
                    const reversed = intersectRectangles([...rects].reverse());
                    expect(forward).toEqual(reversed);
                },
            ),
            { numRuns: 400 },
        );
    });

    it("always produces a positive-area subset contained in every input rectangle", () => {
        fc.assert(
            fc.property(
                fc.array(positiveRectArb, { minLength: 1, maxLength: 5 }),
                (rects) => {
                    const result = intersectRectangles(rects);
                    if (result === null) {
                        // Verify there truly is no common interior
                        const maxX1 = Math.max(...rects.map((r) => r.x));
                        const maxY1 = Math.max(...rects.map((r) => r.y));
                        const minX2 = Math.min(...rects.map((r) => r.x + r.width));
                        const minY2 = Math.min(...rects.map((r) => r.y + r.height));
                        expect(minX2 <= maxX1 || minY2 <= maxY1).toBe(true);
                    } else {
                        expect(result.width).toBeGreaterThan(0);
                        expect(result.height).toBeGreaterThan(0);
                        for (const r of rects) {
                            expect(result.x).toBeGreaterThanOrEqual(r.x);
                            expect(result.y).toBeGreaterThanOrEqual(r.y);
                            expect(result.x + result.width).toBeLessThanOrEqual(r.x + r.width);
                            expect(result.y + result.height).toBeLessThanOrEqual(r.y + r.height);
                        }
                    }
                },
            ),
            { numRuns: 500 },
        );
    });
});

import { describe, expect, it } from "vitest";
import { intersectRectangles, Rectangle } from "../../src/geometry";

describe("intersectRectangles (unit)", () => {
    it("returns null for an empty array", () => {
        expect(intersectRectangles([])).toBeNull();
    });

    it("returns a copy of a single valid rectangle", () => {
        const input: Rectangle = { x: 10, y: 20, width: 300, height: 200 };
        const result = intersectRectangles([input]);
        expect(result).toEqual(input);
        expect(result).not.toBe(input);
    });

    it("computes the overlap of two partially overlapping rectangles", () => {
        const a: Rectangle = { x: 0, y: 0, width: 100, height: 100 };
        const b: Rectangle = { x: 40, y: 60, width: 100, height: 80 };
        expect(intersectRectangles([a, b])).toEqual({
            x: 40,
            y: 60,
            width: 60,
            height: 40,
        });
    });

    it("returns null when rectangles only touch at an edge (zero-width or zero-height)", () => {
        const left: Rectangle = { x: 0, y: 0, width: 100, height: 100 };
        const right: Rectangle = { x: 100, y: 0, width: 100, height: 100 };
        const bottom: Rectangle = { x: 0, y: 100, width: 100, height: 100 };
        expect(intersectRectangles([left, right])).toBeNull();
        expect(intersectRectangles([left, bottom])).toBeNull();
    });

    it("returns null when rectangles are completely disjoint", () => {
        expect(
            intersectRectangles([
                { x: 0, y: 0, width: 50, height: 50 },
                { x: 100, y: 100, width: 50, height: 50 },
            ]),
        ).toBeNull();
    });

    it("handles three or more nested and overlapping rectangles", () => {
        const result = intersectRectangles([
            { x: 0, y: 0, width: 1348, height: 758 },
            { x: 250, y: 0, width: 1098, height: 758 },
            { x: 0, y: 0, width: 1000, height: 758 },
            { x: 0, y: 0, width: 1348, height: 500 },
        ]);
        expect(result).toEqual({ x: 250, y: 0, width: 750, height: 500 });
    });

    it("supports negative coordinates", () => {
        const result = intersectRectangles([
            { x: -50, y: -30, width: 100, height: 100 },
            { x: -20, y: -10, width: 40, height: 50 },
        ]);
        expect(result).toEqual({ x: -20, y: -10, width: 40, height: 50 });
    });

    it("returns null for degenerate or non-finite rectangles in any position", () => {
        const valid: Rectangle = { x: 0, y: 0, width: 100, height: 100 };
        expect(intersectRectangles([{ x: 0, y: 0, width: 0, height: 100 }])).toBeNull();
        expect(intersectRectangles([{ x: 0, y: 0, width: 100, height: 0 }])).toBeNull();
        expect(intersectRectangles([{ x: 0, y: 0, width: -10, height: 50 }])).toBeNull();
        expect(intersectRectangles([{ x: NaN, y: 0, width: 100, height: 100 }])).toBeNull();
        expect(intersectRectangles([{ x: 0, y: Infinity, width: 100, height: 100 }])).toBeNull();
        expect(intersectRectangles([valid, { x: 0, y: 0, width: 0, height: 100 }])).toBeNull();
        expect(intersectRectangles([valid, { x: 0, y: 0, width: 100, height: -5 }])).toBeNull();
        expect(intersectRectangles([valid, { x: 0, y: 0, width: Infinity, height: 100 }])).toBeNull();
    });
});

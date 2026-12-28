import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computePipBounds, DeckOverlays, getScaledMargin } from "../../src/layout";
import { MAX_MARGIN, MAX_SIZE, MIN_MARGIN, MIN_SIZE, Position, Size, ViewMode } from "../../src/util";

const ALL_POSITIONS = [
    Position.Top,
    Position.TopRight,
    Position.Right,
    Position.BottomRight,
    Position.Bottom,
    Position.BottomLeft,
    Position.Left,
    Position.TopLeft,
];

const screenArb: fc.Arbitrary<Size> = fc.record({
    width: fc.integer({ min: 320, max: 7680 }),
    height: fc.integer({ min: 240, max: 4320 }),
});

const positionArb = fc.constantFrom(...ALL_POSITIONS);
const viewModeArb = fc.constantFrom(ViewMode.Picture, ViewMode.Expand);
const sizeArb = fc.double({ min: MIN_SIZE, max: MAX_SIZE, noNaN: true });
const marginArb = fc.integer({ min: MIN_MARGIN, max: MAX_MARGIN });

const overlaysForScreen = (screen: Size): fc.Arbitrary<DeckOverlays> =>
    fc.record({
        nav: fc.option(
            fc.record({
                x: fc.integer({ min: -400, max: 100 }),
                y: fc.constant(0),
                width: fc.integer({ min: 1, max: Math.max(2, Math.floor(screen.width * 0.6)) }),
                height: fc.constant(screen.height),
            }),
            { nil: null },
        ),
        qam: fc.option(
            fc.record({
                x: fc.integer({ min: Math.floor(screen.width * 0.4), max: screen.width }),
                y: fc.constant(0),
                // Intentionally allow qam.width wider than screen.width - qam.x (Steam Machine TV bug!)
                width: fc.integer({ min: 1, max: screen.width }),
                height: fc.constant(screen.height),
            }),
            { nil: null },
        ),
        virtualKeyboard: fc.option(
            fc.record({
                x: fc.constant(0),
                y: fc.integer({ min: 0, max: screen.height }),
                width: fc.constant(screen.width),
                height: fc.integer({ min: 1, max: Math.max(2, Math.floor(screen.height * 0.7)) }),
            }),
            { nil: null },
        ),
    });

const NO_OVERLAYS: DeckOverlays = { nav: null, qam: null, virtualKeyboard: null };

describe("computePipBounds (generative / property-based)", () => {
    it("always produces integer bounds strictly contained within the screen across all screens and overlays", () => {
        fc.assert(
            fc.property(
                screenArb.chain((screen) =>
                    fc.tuple(
                        fc.constant(screen),
                        overlaysForScreen(screen),
                        viewModeArb,
                        positionArb,
                        sizeArb,
                        marginArb,
                    ),
                ),
                ([screen, overlays, viewMode, position, size, margin]) => {
                    const rect = computePipBounds({
                        screen,
                        overlays,
                        viewMode,
                        position,
                        size,
                        margin,
                    });

                    expect(Number.isInteger(rect.x)).toBe(true);
                    expect(Number.isInteger(rect.y)).toBe(true);
                    expect(Number.isInteger(rect.width)).toBe(true);
                    expect(Number.isInteger(rect.height)).toBe(true);

                    expect(rect.width).toBeGreaterThanOrEqual(1);
                    expect(rect.height).toBeGreaterThanOrEqual(1);
                    expect(rect.x).toBeGreaterThanOrEqual(0);
                    expect(rect.y).toBeGreaterThanOrEqual(0);
                    expect(rect.x + rect.width).toBeLessThanOrEqual(screen.width);
                    expect(rect.y + rect.height).toBeLessThanOrEqual(screen.height);
                },
            ),
            { numRuns: 600 },
        );
    });

    it("aligns Right/TopRight/BottomRight to the true right edge of ANY TV/monitor width", () => {
        fc.assert(
            fc.property(
                screenArb,
                fc.constantFrom(Position.Right, Position.TopRight, Position.BottomRight),
                sizeArb,
                marginArb,
                (screen, position, size, margin) => {
                    const rect = computePipBounds({
                        screen,
                        overlays: NO_OVERLAYS,
                        viewMode: ViewMode.Picture,
                        position,
                        size,
                        margin,
                    });

                    const scaledMargin = getScaledMargin(margin, screen);
                    const effectiveMargin = Math.min(
                        scaledMargin,
                        Math.max(0, (screen.width - 1) / 2),
                        Math.max(0, (screen.height - 1) / 2),
                    );
                    const expectedRightEdge = screen.width - effectiveMargin;
                    expect(Math.abs(rect.x + rect.width - expectedRightEdge)).toBeLessThanOrEqual(1.5);
                },
            ),
            { numRuns: 400 },
        );
    });

    it("satisfies horizontal and vertical mirror symmetry for opposite presets", () => {
        fc.assert(
            fc.property(screenArb, sizeArb, marginArb, (screen, size, margin) => {
                const at = (position: Position) =>
                    computePipBounds({
                        screen,
                        overlays: NO_OVERLAYS,
                        viewMode: ViewMode.Picture,
                        position,
                        size,
                        margin,
                    });

                const left = at(Position.Left);
                const right = at(Position.Right);
                expect(left.width).toBe(right.width);
                expect(left.height).toBe(right.height);
                expect(left.y).toBe(right.y);
                // Distance from left edge equals distance from right edge (±1px rounding)
                expect(
                    Math.abs(left.x - (screen.width - (right.x + right.width))),
                ).toBeLessThanOrEqual(1);

                const top = at(Position.Top);
                const bottom = at(Position.Bottom);
                expect(top.width).toBe(bottom.width);
                expect(top.height).toBe(bottom.height);
                expect(top.x).toBe(bottom.x);
                expect(
                    Math.abs(top.y - (screen.height - (bottom.y + bottom.height))),
                ).toBeLessThanOrEqual(1);
            }),
            { numRuns: 300 },
        );
    });

    it("never overlaps QAM even when QAM outerWidth exceeds screen.width - qam.x", () => {
        fc.assert(
            fc.property(
                fc.record({
                    width: fc.integer({ min: 800, max: 3840 }),
                    height: fc.integer({ min: 480, max: 2160 }),
                }),
                positionArb,
                sizeArb,
                marginArb,
                fc.double({ min: 0.55, max: 0.9, noNaN: true }),
                fc.integer({ min: 200, max: 2000 }),
                (screen, position, size, margin, qamFraction, qamOuterWidth) => {
                    const qamX = Math.floor(screen.width * qamFraction);
                    const rect = computePipBounds({
                        screen,
                        overlays: {
                            nav: null,
                            qam: { x: qamX, y: 0, width: qamOuterWidth, height: screen.height },
                            virtualKeyboard: null,
                        },
                        viewMode: ViewMode.Picture,
                        position,
                        size,
                        margin,
                    });

                    expect(rect.x + rect.width).toBeLessThanOrEqual(qamX + 1);
                },
            ),
            { numRuns: 400 },
        );
    });

    it("is monotonic in size: larger size factor never shrinks width or height", () => {
        fc.assert(
            fc.property(
                screenArb,
                positionArb,
                marginArb,
                sizeArb,
                sizeArb,
                (screen, position, margin, s1, s2) => {
                    const [small, large] = s1 <= s2 ? [s1, s2] : [s2, s1];
                    const rSmall = computePipBounds({
                        screen,
                        overlays: NO_OVERLAYS,
                        viewMode: ViewMode.Picture,
                        position,
                        size: small,
                        margin,
                    });
                    const rLarge = computePipBounds({
                        screen,
                        overlays: NO_OVERLAYS,
                        viewMode: ViewMode.Picture,
                        position,
                        size: large,
                        margin,
                    });

                    expect(rLarge.width).toBeGreaterThanOrEqual(rSmall.width);
                    expect(rLarge.height).toBeGreaterThanOrEqual(rSmall.height);
                },
            ),
            { numRuns: 300 },
        );
    });

    it("preserves ~1.85:1 aspect ratio in Picture mode on standard displays", () => {
        fc.assert(
            fc.property(
                fc.record({
                    width: fc.integer({ min: 640, max: 3840 }),
                    height: fc.integer({ min: 400, max: 2160 }),
                }),
                positionArb,
                sizeArb,
                marginArb,
                (screen, position, size, margin) => {
                    const rect = computePipBounds({
                        screen,
                        overlays: NO_OVERLAYS,
                        viewMode: ViewMode.Picture,
                        position,
                        size,
                        margin,
                    });

                    // Only assert aspect ratio when both dimensions are comfortably above 1px rounding noise
                    if (rect.width >= 50 && rect.height >= 25) {
                        const ratio = rect.width / rect.height;
                        expect(ratio).toBeGreaterThan(1.75);
                        expect(ratio).toBeLessThan(1.95);
                    }
                },
            ),
            { numRuns: 300 },
        );
    });
});

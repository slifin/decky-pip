import { describe, expect, it } from "vitest";
import {
    clamp,
    computeAvailableBounds,
    computePipBounds,
    DeckOverlays,
    getPictureSize,
    getScaledMargin,
    getVirtualKeyboardHeight,
    sanitizeScreenSize,
} from "../../src/layout";
import { DEFAULT_SCREEN_HEIGHT, DEFAULT_SCREEN_WIDTH, Position, ViewMode } from "../../src/util";

const NO_OVERLAYS: DeckOverlays = { nav: null, qam: null, virtualKeyboard: null };

describe("layout helpers (unit)", () => {
    it("clamps values and handles inverted bounds safely", () => {
        expect(clamp(5, 0, 10)).toBe(5);
        expect(clamp(-3, 0, 10)).toBe(0);
        expect(clamp(25, 0, 10)).toBe(10);
        expect(clamp(5, 10, 2)).toBe(10);
    });

    it("sanitizes invalid screen sizes back to Steam Deck defaults", () => {
        expect(sanitizeScreenSize({ width: 1348, height: 758 })).toEqual({
            width: 1348,
            height: 758,
        });
        expect(sanitizeScreenSize({ width: 1348.4, height: 757.6 })).toEqual({
            width: 1348,
            height: 758,
        });
        expect(sanitizeScreenSize({ width: 0, height: 758 })).toEqual({
            width: DEFAULT_SCREEN_WIDTH,
            height: DEFAULT_SCREEN_HEIGHT,
        });
        expect(sanitizeScreenSize({ width: 1920, height: 0 })).toEqual({
            width: DEFAULT_SCREEN_WIDTH,
            height: DEFAULT_SCREEN_HEIGHT,
        });
        expect(sanitizeScreenSize({ width: NaN, height: 1080 })).toEqual({
            width: DEFAULT_SCREEN_WIDTH,
            height: DEFAULT_SCREEN_HEIGHT,
        });
        expect(sanitizeScreenSize({ width: 1920, height: Infinity })).toEqual({
            width: DEFAULT_SCREEN_WIDTH,
            height: DEFAULT_SCREEN_HEIGHT,
        });
    });

    it("computes proportional picture size and guards invalid size factors", () => {
        const deckPic = getPictureSize({ width: 854, height: 534 }, 1);
        expect(deckPic.width).toBeCloseTo(341.6, 5);
        expect(deckPic.height).toBeCloseTo(341.6 / 1.85, 5);

        const tvPic = getPictureSize({ width: 1920, height: 1080 }, 0.7);
        expect(tvPic.width).toBeCloseTo(1920 * 0.4 * 0.7, 5);
        expect(tvPic.height).toBeCloseTo((1920 * 0.4 * 0.7) / 1.85, 5);

        expect(getPictureSize({ width: 1000, height: 600 }, 0)).toEqual(
            getPictureSize({ width: 1000, height: 600 }, 1),
        );
        expect(getPictureSize({ width: 1000, height: 600 }, -2)).toEqual(
            getPictureSize({ width: 1000, height: 600 }, 1),
        );
        expect(getPictureSize({ width: 1000, height: 600 }, NaN)).toEqual(
            getPictureSize({ width: 1000, height: 600 }, 1),
        );
    });

    it("scales virtual keyboard height and margin proportionally to screen size", () => {
        expect(getVirtualKeyboardHeight({ width: 854, height: 534 })).toBe(240);
        expect(getVirtualKeyboardHeight({ width: 1920, height: 1080 })).toBe(
            Math.round((1080 * 240) / 534),
        );

        expect(getScaledMargin(30, { width: 854, height: 534 })).toBeCloseTo(30, 5);
        expect(getScaledMargin(30, { width: 1708, height: 1068 })).toBeCloseTo(60, 5);
        expect(getScaledMargin(0, { width: 1920, height: 1080 })).toBe(0);
        expect(getScaledMargin(-10, { width: 1920, height: 1080 })).toBe(0);
        expect(getScaledMargin(NaN, { width: 1920, height: 1080 })).toBe(0);
    });
});

describe("computeAvailableBounds (unit)", () => {
    it("returns full screen when no overlays are open", () => {
        expect(computeAvailableBounds({ width: 1348, height: 758 }, NO_OVERLAYS)).toEqual({
            x: 0,
            y: 0,
            width: 1348,
            height: 758,
        });
    });

    it("anchors QAM on qam.x even when qam.width exceeds the covered slice on a 4K Steam Machine TV", () => {
        // Real Steam Machine 4K TV reading from PR #19: screen 1348x758, QAM x=1000, outerWidth=855.
        // Old code did 1348 - 855 = 493 (or on 854: 854 - 855 = -1 -> fallback fullscreen!).
        const available = computeAvailableBounds(
            { width: 1348, height: 758 },
            {
                nav: null,
                qam: { x: 1000, y: 0, width: 855, height: 758 },
                virtualKeyboard: null,
            },
        );
        expect(available).toEqual({ x: 0, y: 0, width: 1000, height: 758 });
    });

    it("computes nav menu right edge using nav.x + nav.width (including negative slide-in x)", () => {
        const slidingIn = computeAvailableBounds(
            { width: 1348, height: 758 },
            {
                nav: { x: -100, y: 0, width: 300, height: 758 },
                qam: null,
                virtualKeyboard: null,
            },
        );
        expect(slidingIn).toEqual({ x: 200, y: 0, width: 1148, height: 758 });

        const fullyOffscreen = computeAvailableBounds(
            { width: 1348, height: 758 },
            {
                nav: { x: -300, y: 0, width: 300, height: 758 },
                qam: null,
                virtualKeyboard: null,
            },
        );
        expect(fullyOffscreen).toEqual({ x: 0, y: 0, width: 1348, height: 758 });
    });

    it("ignores overlays that cover 0px or the entire screen, and falls back to full screen if nav and qam overlap completely", () => {
        const overlappingMenus = computeAvailableBounds(
            { width: 1000, height: 600 },
            {
                nav: { x: 0, y: 0, width: 600, height: 600 },
                qam: { x: 500, y: 0, width: 500, height: 600 },
                virtualKeyboard: null,
            },
        );
        expect(overlappingMenus).toEqual({ x: 0, y: 0, width: 1000, height: 600 });

        const fullWidthNav = computeAvailableBounds(
            { width: 1000, height: 600 },
            {
                nav: { x: 0, y: 0, width: 1000, height: 600 },
                qam: null,
                virtualKeyboard: null,
            },
        );
        expect(fullWidthNav).toEqual({ x: 0, y: 0, width: 1000, height: 600 });

        const zeroQam = computeAvailableBounds(
            { width: 1000, height: 600 },
            {
                nav: null,
                qam: { x: 0, y: 0, width: 300, height: 600 },
                virtualKeyboard: null,
            },
        );
        expect(zeroQam).toEqual({ x: 0, y: 0, width: 1000, height: 600 });

        const offscreenQam = computeAvailableBounds(
            { width: 1000, height: 600 },
            {
                nav: null,
                qam: { x: 1000, y: 0, width: 300, height: 600 },
                virtualKeyboard: null,
            },
        );
        expect(offscreenQam).toEqual({ x: 0, y: 0, width: 1000, height: 600 });
    });

    it("reserves space above the virtual keyboard when visible", () => {
        const available = computeAvailableBounds(
            { width: 1348, height: 758 },
            {
                nav: null,
                qam: null,
                virtualKeyboard: { x: 0, y: 417, width: 1348, height: 341 },
            },
        );
        expect(available).toEqual({ x: 0, y: 0, width: 1348, height: 417 });
    });
});

describe("computePipBounds (unit) - Steam Machine TV & Steam Deck positioning", () => {
    it("places 'Right' at the actual right edge of a Steam Machine 4K TV (1348x758), NOT in the middle", () => {
        const screen = { width: 1348, height: 758 };
        const rect = computePipBounds({
            screen,
            overlays: NO_OVERLAYS,
            viewMode: ViewMode.Picture,
            position: Position.Right,
            size: 1,
            margin: 30,
        });

        const expectedMargin = Math.round(getScaledMargin(30, screen));
        expect(rect.x + rect.width).toBeGreaterThanOrEqual(screen.width - expectedMargin - 1);
        expect(rect.x + rect.width).toBeLessThanOrEqual(screen.width - expectedMargin + 1);
        // Previously hardcoded 854 put the right edge at 824 (near center of 1348)!
        expect(rect.x + rect.width).toBeGreaterThan(1200);
        // Vertically centered (within half-pixel rounding for integer coordinates)
        expect(Math.abs(rect.y + rect.height / 2 - screen.height / 2)).toBeLessThanOrEqual(0.5);
    });

    it("places 'Right' at the actual right edge of a 1920x1080 TV", () => {
        const screen = { width: 1920, height: 1080 };
        const rect = computePipBounds({
            screen,
            overlays: NO_OVERLAYS,
            viewMode: ViewMode.Picture,
            position: Position.Right,
            size: 1,
            margin: 0,
        });

        expect(rect.x + rect.width).toBe(1920);
        expect(rect.width).toBe(Math.round(1920 * 0.4));
        expect(Math.abs(rect.y + rect.height / 2 - 540)).toBeLessThanOrEqual(0.5);
    });

    it("places all 8 positions accurately on a Steam Deck (854x534)", () => {
        const screen = { width: 854, height: 534 };
        const margin = 30;
        const size = 1;
        const at = (position: Position) =>
            computePipBounds({
                screen,
                overlays: NO_OVERLAYS,
                viewMode: ViewMode.Picture,
                position,
                size,
                margin,
            });

        const tl = at(Position.TopLeft);
        const t = at(Position.Top);
        const tr = at(Position.TopRight);
        const r = at(Position.Right);
        const br = at(Position.BottomRight);
        const b = at(Position.Bottom);
        const bl = at(Position.BottomLeft);
        const l = at(Position.Left);

        expect(tl.x).toBe(margin);
        expect(tl.y).toBe(margin);

        expect(tr.x + tr.width).toBe(screen.width - margin);
        expect(tr.y).toBe(margin);

        expect(br.x + br.width).toBe(screen.width - margin);
        expect(br.y + br.height).toBe(screen.height - margin);

        expect(bl.x).toBe(margin);
        expect(bl.y + bl.height).toBe(screen.height - margin);

        // Center-top & center-bottom have identical x
        expect(t.x).toBe(b.x);
        expect(t.y).toBe(margin);
        expect(b.y + b.height).toBe(screen.height - margin);

        // Center-left & center-right have identical y
        expect(l.y).toBe(r.y);
        expect(l.x).toBe(margin);
        expect(r.x + r.width).toBe(screen.width - margin);

        // Strict ordering: left < center < right, top < middle < bottom
        expect(tl.x).toBeLessThan(t.x);
        expect(t.x).toBeLessThan(tr.x);
        expect(tl.y).toBeLessThan(l.y);
        expect(l.y).toBeLessThan(bl.y);
    });

    it("tucks TopRight against QAM left edge when QAM is open and returns to screen edge when closed", () => {
        const screen = { width: 1348, height: 758 };
        const openQam = computePipBounds({
            screen,
            overlays: {
                nav: null,
                qam: { x: 1000, y: 0, width: 855, height: 758 },
                virtualKeyboard: null,
            },
            viewMode: ViewMode.Picture,
            position: Position.TopRight,
            size: 0.7,
            margin: 30,
        });

        const closedQam = computePipBounds({
            screen,
            overlays: NO_OVERLAYS,
            viewMode: ViewMode.Picture,
            position: Position.TopRight,
            size: 0.7,
            margin: 30,
        });

        expect(openQam.x + openQam.width).toBeLessThan(1000);
        expect(closedQam.x + closedQam.width).toBeGreaterThan(1250);
    });

    it("fills the available area minus scaled expand margin in Expand mode", () => {
        const screen = { width: 1920, height: 1080 };
        const rect = computePipBounds({
            screen,
            overlays: NO_OVERLAYS,
            viewMode: ViewMode.Expand,
            position: Position.TopLeft,
            size: 0.7,
            margin: 60, // Expand mode ignores user margin and uses EXPAND_MARGIN (30)
        });

        const expectedMargin = Math.round(getScaledMargin(30, screen));
        expect(rect.x).toBe(expectedMargin);
        expect(rect.y).toBe(expectedMargin);
        expect(rect.width).toBe(screen.width - expectedMargin * 2);
        expect(rect.height).toBe(screen.height - expectedMargin * 2);
    });

    it("scales down picture proportionally instead of overflowing when space is very narrow", () => {
        const screen = { width: 854, height: 534 };
        const rect = computePipBounds({
            screen,
            overlays: {
                nav: { x: 0, y: 0, width: 350, height: 534 },
                qam: { x: 550, y: 0, width: 304, height: 534 },
                virtualKeyboard: null,
            },
            viewMode: ViewMode.Picture,
            position: Position.Right,
            size: 1.3,
            margin: 30,
        });

        // Available width is 200px, minus 60px margin = 140px
        expect(rect.x).toBeGreaterThanOrEqual(350);
        expect(rect.x + rect.width).toBeLessThanOrEqual(550);
        expect(rect.width).toBe(140);
        expect(rect.width / rect.height).toBeCloseTo(1.85, 1);
    });
});

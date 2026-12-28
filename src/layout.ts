import { intersectRectangles, Rectangle } from "./geometry";
import {
    DEFAULT_SCREEN_HEIGHT,
    DEFAULT_SCREEN_WIDTH,
    EXPAND_MARGIN,
    PICTURE_ASPECT_RATIO,
    PICTURE_WIDTH_RATIO,
    Position,
    Size,
    ViewMode,
    VIRTUAL_KEYBOARD_HEIGHT_RATIO,
} from "./util";

export interface DeckOverlays {
    nav: Rectangle | null;
    qam: Rectangle | null;
    virtualKeyboard: Rectangle | null;
}

export interface LayoutOptions {
    screen: Size;
    overlays: DeckOverlays;
    viewMode: ViewMode;
    position: Position;
    size: number;
    margin: number;
}

export const clamp = (value: number, min: number, max: number): number => {
    if (min > max) return min;
    return Math.min(Math.max(value, min), max);
};

export const sanitizeScreenSize = (screen: Size): Size => {
    const valid =
        Number.isFinite(screen.width) &&
        Number.isFinite(screen.height) &&
        screen.width >= 1 &&
        screen.height >= 1;

    return valid
        ? { width: Math.round(screen.width), height: Math.round(screen.height) }
        : { width: DEFAULT_SCREEN_WIDTH, height: DEFAULT_SCREEN_HEIGHT };
};

export const getPictureSize = (screen: Size, sizeFactor: number): Size => {
    const safeFactor = Number.isFinite(sizeFactor) && sizeFactor > 0 ? sizeFactor : 1;
    const width = screen.width * PICTURE_WIDTH_RATIO * safeFactor;
    return {
        width,
        height: width / PICTURE_ASPECT_RATIO,
    };
};

export const getVirtualKeyboardHeight = (screen: Size): number =>
    Math.round(screen.height * VIRTUAL_KEYBOARD_HEIGHT_RATIO);

export const getScaledMargin = (rawMargin: number, screen: Size): number => {
    const safeMargin = Number.isFinite(rawMargin) && rawMargin > 0 ? rawMargin : 0;
    return safeMargin * (screen.width / DEFAULT_SCREEN_WIDTH);
};

export const computeAvailableBounds = (screen: Size, overlays: DeckOverlays): Rectangle => {
    const fullScreen: Rectangle = {
        x: 0,
        y: 0,
        width: screen.width,
        height: screen.height,
    };

    const candidates: Rectangle[] = [fullScreen];

    if (overlays.nav && Number.isFinite(overlays.nav.x) && Number.isFinite(overlays.nav.width)) {
        const navRight = clamp(overlays.nav.x + overlays.nav.width, 0, screen.width);
        if (navRight > 0 && navRight < screen.width) {
            candidates.push({
                x: navRight,
                y: 0,
                width: screen.width - navRight,
                height: screen.height,
            });
        }
    }

    if (overlays.qam && Number.isFinite(overlays.qam.x)) {
        // Anchor on the QAM's left edge (x) rather than `screen.width - qam.width`.
        // On non-Deck displays (e.g., Steam Machine on a 4K TV), the QAM browser window's
        // outerWidth can be wider than the slice of screen it actually overlaps.
        const qamLeft = clamp(overlays.qam.x, 0, screen.width);
        if (qamLeft > 0 && qamLeft < screen.width) {
            candidates.push({
                x: 0,
                y: 0,
                width: qamLeft,
                height: screen.height,
            });
        }
    }

    if (overlays.virtualKeyboard && Number.isFinite(overlays.virtualKeyboard.height)) {
        const kbHeight = clamp(overlays.virtualKeyboard.height, 0, screen.height);
        if (kbHeight > 0 && kbHeight < screen.height) {
            candidates.push({
                x: 0,
                y: 0,
                width: screen.width,
                height: screen.height - kbHeight,
            });
        }
    }

    return intersectRectangles(candidates) ?? fullScreen;
};

const roundAndContain = (rect: Rectangle, screen: Size): Rectangle => {
    const width = clamp(Math.round(rect.width), 1, screen.width);
    const height = clamp(Math.round(rect.height), 1, screen.height);
    const x = clamp(Math.round(rect.x), 0, screen.width - width);
    const y = clamp(Math.round(rect.y), 0, screen.height - height);

    return { x, y, width, height };
};

export const computePipBounds = (options: LayoutOptions): Rectangle => {
    const screen = sanitizeScreenSize(options.screen);
    const available = computeAvailableBounds(screen, options.overlays);

    const rawMargin = options.viewMode === ViewMode.Expand ? EXPAND_MARGIN : options.margin;
    const scaledMargin = Math.round(getScaledMargin(rawMargin, screen));
    const effectiveMargin = Math.floor(
        Math.min(
            scaledMargin,
            Math.max(0, (available.width - 1) / 2),
            Math.max(0, (available.height - 1) / 2),
        ),
    );

    const inner: Rectangle = {
        x: available.x + effectiveMargin,
        y: available.y + effectiveMargin,
        width: available.width - effectiveMargin * 2,
        height: available.height - effectiveMargin * 2,
    };

    if (options.viewMode === ViewMode.Expand) {
        return roundAndContain(inner, screen);
    }

    const rawPicture = getPictureSize(screen, options.size);
    const fitScale = Math.min(
        1,
        inner.width / rawPicture.width,
        inner.height / rawPicture.height,
    );
    const pictureWidth = rawPicture.width * fitScale;
    const pictureHeight = rawPicture.height * fitScale;

    let x = inner.x;
    let y = inner.y;

    switch (options.position) {
        case Position.Top:
            x += (inner.width - pictureWidth) / 2;
            break;
        case Position.TopRight:
            x += inner.width - pictureWidth;
            break;
        case Position.Right:
            x += inner.width - pictureWidth;
            y += (inner.height - pictureHeight) / 2;
            break;
        case Position.BottomRight:
            x += inner.width - pictureWidth;
            y += inner.height - pictureHeight;
            break;
        case Position.Bottom:
            x += (inner.width - pictureWidth) / 2;
            y += inner.height - pictureHeight;
            break;
        case Position.BottomLeft:
            y += inner.height - pictureHeight;
            break;
        case Position.Left:
            y += (inner.height - pictureHeight) / 2;
            break;
        case Position.TopLeft:
            break;
    }

    return roundAndContain(
        { x, y, width: pictureWidth, height: pictureHeight },
        screen,
    );
};

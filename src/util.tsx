// Steam Deck's logical UI resolution (1280x800 at 1.5x DPR).
// Used only as a baseline for proportional scaling and as a fallback
// when Steam's live browser window dimensions cannot be read.
export const DEFAULT_SCREEN_WIDTH = 854;
export const DEFAULT_SCREEN_HEIGHT = 534;

export const PICTURE_WIDTH_RATIO = 0.4;
export const PICTURE_ASPECT_RATIO = 1.85;
export const VIRTUAL_KEYBOARD_HEIGHT_RATIO = 240 / DEFAULT_SCREEN_HEIGHT;
export const EXPAND_MARGIN = 30;
export const DEFAULT_MARGIN = 30;
export const DEFAULT_SIZE = 1;
export const MIN_SIZE = 0.7;
export const MAX_SIZE = 1.3;
export const MIN_MARGIN = 0;
export const MAX_MARGIN = 60;
export const DEFAULT_URL = "https://netflix.com";

export interface Size {
    width: number;
    height: number;
}

export enum ViewMode {
    Expand = 1,
    Picture = 2,
    Closed = 3,
}

export enum Position {
    Top,
    TopRight,
    Right,
    BottomRight,
    Bottom,
    BottomLeft,
    Left,
    TopLeft,
}

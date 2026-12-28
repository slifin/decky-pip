import { StateManager } from "cotton-box";
import {
    DEFAULT_MARGIN,
    DEFAULT_SIZE,
    DEFAULT_URL,
    MAX_MARGIN,
    MAX_SIZE,
    MIN_MARGIN,
    MIN_SIZE,
    Position,
    ViewMode,
} from "./util";
import { State } from "./globalState";

export const STORAGE_KEY = "pip";

export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

export const createDefaultState = (): State => ({
    viewMode: ViewMode.Closed,
    visible: true,
    position: Position.TopRight,
    margin: DEFAULT_MARGIN,
    size: DEFAULT_SIZE,
    url: DEFAULT_URL,
});

const VALID_POSITIONS = new Set<number>([
    Position.Top,
    Position.TopRight,
    Position.Right,
    Position.BottomRight,
    Position.Bottom,
    Position.BottomLeft,
    Position.Left,
    Position.TopLeft,
]);

const getDefaultStorage = (): StorageLike | null => {
    try {
        return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
        return null;
    }
};

export const loadSavedState = (storage?: StorageLike | null): State => {
    const defaults = createDefaultState();
    const store = storage === undefined ? getDefaultStorage() : storage;

    if (!store) {
        return defaults;
    }

    let raw: string | null;
    try {
        raw = store.getItem(STORAGE_KEY);
    } catch {
        return defaults;
    }

    if (!raw) {
        return defaults;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return defaults;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return defaults;
    }

    const record = parsed as Record<string, unknown>;

    if (typeof record.position === "number" && VALID_POSITIONS.has(record.position)) {
        defaults.position = record.position as Position;
    }

    if (
        typeof record.margin === "number" &&
        Number.isFinite(record.margin) &&
        record.margin >= MIN_MARGIN &&
        record.margin <= MAX_MARGIN
    ) {
        defaults.margin = record.margin;
    }

    if (
        typeof record.size === "number" &&
        Number.isFinite(record.size) &&
        record.size >= MIN_SIZE &&
        record.size <= MAX_SIZE
    ) {
        defaults.size = record.size;
    }

    if (typeof record.url === "string" && record.url.trim().length > 0) {
        defaults.url = record.url;
    }

    return defaults;
};

export const saveState = (
    state: Pick<State, "position" | "margin" | "size" | "url">,
    storage?: StorageLike | null,
): void => {
    const store = storage === undefined ? getDefaultStorage() : storage;
    if (!store) {
        return;
    }

    try {
        const { position, margin, size, url } = state;
        store.setItem(STORAGE_KEY, JSON.stringify({ position, margin, size, url }));
    } catch {
        // Ignore storage quota or security errors
    }
};

export const createPluginState = (storage?: StorageLike | null): StateManager<State> => {
    const state = new StateManager<State>(loadSavedState(storage));

    state.watch(({ position, margin, size, url }) =>
        saveState({ position, margin, size, url }, storage),
    );

    return state;
};

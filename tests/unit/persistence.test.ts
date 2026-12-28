import { describe, expect, it, vi } from "vitest";
import {
    createDefaultState,
    createPluginState,
    loadSavedState,
    saveState,
    STORAGE_KEY,
    StorageLike,
} from "../../src/persistence";
import {
    DEFAULT_MARGIN,
    DEFAULT_SIZE,
    DEFAULT_URL,
    Position,
    ViewMode,
} from "../../src/util";

const makeMemoryStorage = (initial: Record<string, string> = {}): StorageLike & {
    data: Record<string, string>;
} => {
    const data = { ...initial };
    return {
        data,
        getItem: (key) => (key in data ? data[key] : null),
        setItem: (key, value) => {
            data[key] = value;
        },
    };
};

describe("state persistence (unit)", () => {
    it("returns default state when storage is null or empty", () => {
        expect(loadSavedState(null)).toEqual(createDefaultState());
        expect(loadSavedState(makeMemoryStorage())).toEqual(createDefaultState());
    });

    it("recovers safely from corrupted JSON, arrays, and throwing storage", () => {
        expect(loadSavedState(makeMemoryStorage({ [STORAGE_KEY]: "{not-valid-json" }))).toEqual(
            createDefaultState(),
        );
        expect(loadSavedState(makeMemoryStorage({ [STORAGE_KEY]: "[1, 2, 3]" }))).toEqual(
            createDefaultState(),
        );
        expect(loadSavedState(makeMemoryStorage({ [STORAGE_KEY]: '"hello"' }))).toEqual(
            createDefaultState(),
        );

        const brokenStorage: StorageLike = {
            getItem: () => {
                throw new Error("storage denied");
            },
            setItem: () => {
                throw new Error("quota exceeded");
            },
        };
        expect(loadSavedState(brokenStorage)).toEqual(createDefaultState());
        expect(() =>
            saveState(
                {
                    position: Position.Right,
                    margin: 15,
                    size: 1,
                    url: "https://youtube.com",
                },
                brokenStorage,
            ),
        ).not.toThrow();
    });

    it("loads valid saved fields and rejects out-of-range or invalid values", () => {
        const storage = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: Position.Right,
                margin: 45,
                size: 1.3,
                url: "https://twitch.tv",
                viewMode: ViewMode.Expand, // must NOT overwrite default Closed on startup
            }),
        });

        expect(loadSavedState(storage)).toEqual({
            viewMode: ViewMode.Closed,
            visible: true,
            position: Position.Right,
            margin: 45,
            size: 1.3,
            url: "https://twitch.tv",
        });

        // Boundary values (min and max) are accepted
        const minBounds = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: Position.Top,
                margin: 0,
                size: 0.7,
                url: "https://example.com",
            }),
        });
        expect(loadSavedState(minBounds)).toMatchObject({
            position: Position.Top,
            margin: 0,
            size: 0.7,
            url: "https://example.com",
        });

        const maxBounds = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: Position.TopLeft,
                margin: 60,
                size: 1.3,
                url: "https://example.org",
            }),
        });
        expect(loadSavedState(maxBounds)).toMatchObject({
            position: Position.TopLeft,
            margin: 60,
            size: 1.3,
            url: "https://example.org",
        });

        // Out-of-range, null JSON, and wrong-type values fall back to defaults
        expect(loadSavedState(makeMemoryStorage({ [STORAGE_KEY]: "null" }))).toEqual(
            createDefaultState(),
        );

        const invalidValues = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: 999,
                margin: -5,
                size: 50,
                url: "   ",
            }),
        });
        expect(loadSavedState(invalidValues)).toEqual({
            viewMode: ViewMode.Closed,
            visible: true,
            position: Position.TopRight,
            margin: DEFAULT_MARGIN,
            size: DEFAULT_SIZE,
            url: DEFAULT_URL,
        });

        const wrongTypes = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: "Right",
                margin: "30",
                size: "1",
                url: 12345,
            }),
        });
        expect(loadSavedState(wrongTypes)).toEqual(createDefaultState());

        const slightlyOutOfBounds = makeMemoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                position: -1,
                margin: 61,
                size: 0.69,
                url: "",
            }),
        });
        expect(loadSavedState(slightlyOutOfBounds)).toEqual(createDefaultState());
    });

    it("uses global localStorage when storage argument is omitted and ignores null storage on save", () => {
        const mem = makeMemoryStorage();
        vi.stubGlobal("localStorage", mem);
        try {
            expect(loadSavedState()).toEqual(createDefaultState());

            saveState({
                position: Position.Left,
                margin: 15,
                size: 0.85,
                url: "https://vimeo.com",
            });
            expect(loadSavedState()).toMatchObject({
                position: Position.Left,
                margin: 15,
                size: 0.85,
                url: "https://vimeo.com",
            });

            expect(() =>
                saveState(
                    {
                        position: Position.Left,
                        margin: 15,
                        size: 0.85,
                        url: "https://vimeo.com",
                    },
                    null,
                ),
            ).not.toThrow();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("persists state mutations automatically through createPluginState", () => {
        const storage = makeMemoryStorage();
        const manager = createPluginState(storage);

        manager.set({
            ...manager.get(),
            position: Position.BottomLeft,
            margin: 15,
            size: 0.85,
            url: "https://youtube.com",
        });

        expect(JSON.parse(storage.data[STORAGE_KEY])).toEqual({
            position: Position.BottomLeft,
            margin: 15,
            size: 0.85,
            url: "https://youtube.com",
        });
    });
});

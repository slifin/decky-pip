import { beforeEach, describe, expect, it } from "vitest";
import {
    getDeckComponentBounds,
    getDocumentBounds,
    getMainWindowInstance,
    getScreenSize,
    isVirtualKeyboardVisible,
    readLiveScreenSize,
    resetScreenSizeCache,
    ScreenEnvironment,
} from "../../src/screen";
import { DEFAULT_SCREEN_HEIGHT, DEFAULT_SCREEN_WIDTH } from "../../src/util";

describe("screen detection (unit)", () => {
    beforeEach(() => {
        resetScreenSizeCache();
    });

    it("reads live dimensions from Router WindowStore BrowserWindow", () => {
        const env: ScreenEnvironment = {
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 1920, innerHeight: 1080 },
                },
            },
        };
        expect(readLiveScreenSize(env)).toEqual({ width: 1920, height: 1080 });
        expect(getScreenSize(env)).toEqual({ width: 1920, height: 1080 });
    });

    it("falls back to m_BrowserWindow and SteamUIStore when Router WindowStore is unavailable", () => {
        const env: ScreenEnvironment = {
            steamUIStore: {
                WindowStore: {
                    GamepadUIMainWindowInstance: {
                        m_BrowserWindow: { innerWidth: 1348, innerHeight: 758 },
                    },
                },
            },
        };
        expect(getMainWindowInstance(env)).toBeDefined();
        expect(readLiveScreenSize(env)).toEqual({ width: 1348, height: 758 });
    });

    it("caches the last valid live reading across momentary empty readings", () => {
        const liveEnv: ScreenEnvironment = {
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 1348, innerHeight: 758 },
                },
            },
        };
        const transientEmptyEnv: ScreenEnvironment = {
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 0, innerHeight: 0 },
                },
            },
        };

        expect(getScreenSize(liveEnv)).toEqual({ width: 1348, height: 758 });
        expect(getScreenSize(transientEmptyEnv)).toEqual({ width: 1348, height: 758 });
    });

    it("falls back to Steam Deck 854x534 when no valid reading has ever been seen", () => {
        const emptyEnv: ScreenEnvironment = { windowStore: {} };
        expect(readLiveScreenSize(emptyEnv)).toBeNull();
        expect(getScreenSize(emptyEnv)).toEqual({
            width: DEFAULT_SCREEN_WIDTH,
            height: DEFAULT_SCREEN_HEIGHT,
        });
    });

    it("rejects non-finite or non-positive live dimensions", () => {
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: 0, innerHeight: 800 },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: 1280, innerHeight: 0 },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: -100, innerHeight: 800 },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: NaN, innerHeight: 800 },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: 1920, innerHeight: NaN },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: "1920" as any, innerHeight: 1080 },
                    },
                },
            }),
        ).toBeNull();
        expect(
            readLiveScreenSize({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        BrowserWindow: { innerWidth: 1920, innerHeight: "1080" as any },
                    },
                },
            }),
        ).toBeNull();
    });

    it("detects virtual keyboard visibility via steamUIStore fallback and handles missing stores", () => {
        expect(
            isVirtualKeyboardVisible({
                steamUIStore: {
                    WindowStore: {
                        GamepadUIMainWindowInstance: {
                            m_VirtualKeyboardManager: {
                                IsShowingVirtualKeyboard: { m_currentValue: true },
                            },
                        },
                    },
                },
            }),
        ).toBe(true);
        expect(isVirtualKeyboardVisible({})).toBe(false);
    });

    it("detects virtual keyboard visibility via m_currentValue or Value across main and auxiliary windows", () => {
        expect(
            isVirtualKeyboardVisible({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        m_VirtualKeyboardManager: {
                            IsShowingVirtualKeyboard: { m_currentValue: true },
                        },
                    },
                },
            }),
        ).toBe(true);

        expect(
            isVirtualKeyboardVisible({
                windowStore: {
                    GamepadUIMainWindowInstance: {},
                    SteamUIWindows: [
                        {
                            VirtualKeyboardManager: {
                                IsShowingVirtualKeyboard: { Value: true },
                            },
                        },
                    ],
                },
            }),
        ).toBe(true);

        expect(
            isVirtualKeyboardVisible({
                windowStore: {
                    GamepadUIMainWindowInstance: {
                        m_VirtualKeyboardManager: {
                            IsShowingVirtualKeyboard: { m_currentValue: false },
                        },
                    },
                },
            }),
        ).toBe(false);
    });

    it("ignores stale 'virtual keyboard' navigation trees when keyboard manager reports hidden", () => {
        const bounds = getDeckComponentBounds({
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 1348, innerHeight: 758 },
                    m_VirtualKeyboardManager: {
                        IsShowingVirtualKeyboard: { m_currentValue: false },
                    },
                },
            },
            getNavigationTrees: () => [
                {
                    id: "virtual keyboard",
                    m_Root: {
                        m_element: {
                            ownerDocument: {
                                defaultView: {
                                    document: { hidden: false },
                                    screenLeft: 0,
                                    screenTop: 500,
                                    outerWidth: 1348,
                                    outerHeight: 258,
                                },
                            },
                        },
                    },
                },
            ],
        });

        expect(bounds.virtualKeyboard).toBeNull();
    });

    it("extracts visible nav and QAM bounds and ignores hidden or invalid documents", () => {
        const makeTree = (
            id: string,
            hidden: boolean,
            rect: { x: number; y: number; width: number; height: number },
        ) => {
            const doc: any = { hidden };
            const defaultView = {
                document: doc,
                screenLeft: rect.x,
                screenTop: rect.y,
                outerWidth: rect.width,
                outerHeight: rect.height,
            };
            doc.defaultView = defaultView;
            return {
                id,
                m_Root: {
                    m_element: {
                        ownerDocument: doc,
                    },
                },
            };
        };

        const bounds = getDeckComponentBounds({
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 1348, innerHeight: 758 },
                    m_VirtualKeyboardManager: {
                        IsShowingVirtualKeyboard: { m_currentValue: true },
                    },
                },
            },
            getNavigationTrees: () => [
                makeTree("MainNavMenuContainer", true, { x: 0, y: 0, width: 250, height: 758 }),
                makeTree("QuickAccess-NA", false, { x: 1000, y: 0, width: 855, height: 758 }),
            ],
        });

        expect(bounds.screen).toEqual({ width: 1348, height: 758 });
        expect(bounds.nav).toBeNull();
        expect(bounds.qam).toEqual({ x: 1000, y: 0, width: 855, height: 758 });
        expect(bounds.virtualKeyboard).toEqual({
            x: 0,
            y: 758 - Math.round((758 * 240) / 534),
            width: 1348,
            height: Math.round((758 * 240) / 534),
        });
    });

    it("validates document bounds rigorously", () => {
        expect(getDocumentBounds(null)).toBeNull();
        expect(getDocumentBounds({})).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: 0, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: 100, outerHeight: 0 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: NaN, screenTop: 0, outerWidth: 100, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: NaN, outerWidth: 100, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: Infinity, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: 100, outerHeight: Infinity },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: "0", screenTop: 0, outerWidth: 100, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: "0", outerWidth: 100, outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: "100", outerHeight: 100 },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 0, screenTop: 0, outerWidth: 100, outerHeight: "100" },
            }),
        ).toBeNull();
        expect(
            getDocumentBounds({
                defaultView: { screenLeft: 10, screenTop: 20, outerWidth: 300, outerHeight: 400 },
            }),
        ).toEqual({ x: 10, y: 20, width: 300, height: 400 });
    });

    it("handles default env and missing getNavigationTrees safely", () => {
        const bounds = getDeckComponentBounds({
            windowStore: {
                GamepadUIMainWindowInstance: {
                    BrowserWindow: { innerWidth: 1280, innerHeight: 720 },
                },
            },
        });
        expect(bounds).toEqual({
            screen: { width: 1280, height: 720 },
            nav: null,
            qam: null,
            virtualKeyboard: null,
        });
        expect(getDeckComponentBounds().screen).toEqual({ width: 1280, height: 720 });
    });
});

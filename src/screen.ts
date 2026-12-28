import { Router, getGamepadNavigationTrees } from "@decky/ui";
import { Rectangle } from "./geometry";
import { DeckOverlays, getVirtualKeyboardHeight } from "./layout";
import { DEFAULT_SCREEN_HEIGHT, DEFAULT_SCREEN_WIDTH, Size } from "./util";

export interface SteamWindowLike {
    BrowserWindow?: { innerWidth?: number; innerHeight?: number };
    m_BrowserWindow?: { innerWidth?: number; innerHeight?: number };
    m_VirtualKeyboardManager?: {
        IsShowingVirtualKeyboard?: { m_currentValue?: boolean; Value?: boolean };
    };
    VirtualKeyboardManager?: {
        IsShowingVirtualKeyboard?: { m_currentValue?: boolean; Value?: boolean };
    };
}

export interface SteamWindowStoreLike {
    GamepadUIMainWindowInstance?: SteamWindowLike;
    SteamUIWindows?: SteamWindowLike[];
}

export interface NavigationTreeLike {
    id?: string;
    m_Root?: {
        m_element?: {
            ownerDocument?: {
                hidden?: boolean;
                defaultView?: {
                    document?: { hidden?: boolean };
                    screenLeft?: number;
                    screenTop?: number;
                    outerWidth?: number;
                    outerHeight?: number;
                };
            };
        };
    };
}

export interface ScreenEnvironment {
    windowStore?: SteamWindowStoreLike;
    steamUIStore?: { WindowStore?: SteamWindowStoreLike };
    getNavigationTrees?: () => NavigationTreeLike[];
}

export interface DeckComponentBounds extends DeckOverlays {
    screen: Size;
}

const getDefaultEnv = (): ScreenEnvironment => ({
    windowStore: Router?.WindowStore as SteamWindowStoreLike | undefined,
    steamUIStore: (globalThis as any)?.SteamUIStore as
        | { WindowStore?: SteamWindowStoreLike }
        | undefined,
    getNavigationTrees: () => {
        try {
            return (getGamepadNavigationTrees?.() as NavigationTreeLike[] | undefined) ?? [];
        } catch {
            return [];
        }
    },
});

export const getMainWindowInstance = (env?: ScreenEnvironment): SteamWindowLike | undefined => {
    const resolved = env ?? getDefaultEnv();
    return (
        resolved.windowStore?.GamepadUIMainWindowInstance ??
        resolved.steamUIStore?.WindowStore?.GamepadUIMainWindowInstance
    );
};

export const readLiveScreenSize = (env?: ScreenEnvironment): Size | null => {
    const instance = getMainWindowInstance(env);
    const browserWindow = instance?.BrowserWindow ?? instance?.m_BrowserWindow;
    const width = browserWindow?.innerWidth;
    const height = browserWindow?.innerHeight;

    if (
        typeof width === "number" &&
        typeof height === "number" &&
        Number.isFinite(width) &&
        Number.isFinite(height) &&
        width > 0 &&
        height > 0
    ) {
        return { width, height };
    }

    return null;
};

let lastKnownScreenSize: Size | null = null;

export const resetScreenSizeCache = (): void => {
    lastKnownScreenSize = null;
};

export const getScreenSize = (env?: ScreenEnvironment): Size => {
    const live = readLiveScreenSize(env);
    if (live) {
        lastKnownScreenSize = live;
        return live;
    }

    return lastKnownScreenSize ?? { width: DEFAULT_SCREEN_WIDTH, height: DEFAULT_SCREEN_HEIGHT };
};

export const isVirtualKeyboardVisible = (env?: ScreenEnvironment): boolean => {
    const resolved = env ?? getDefaultEnv();
    const store = resolved.windowStore ?? resolved.steamUIStore?.WindowStore;
    const instances: (SteamWindowLike | undefined)[] = [
        store?.GamepadUIMainWindowInstance,
        ...(store?.SteamUIWindows ?? []),
    ];

    return instances.some((instance) => {
        const manager = instance?.m_VirtualKeyboardManager ?? instance?.VirtualKeyboardManager;
        const flag = manager?.IsShowingVirtualKeyboard;
        return flag?.m_currentValue === true || flag?.Value === true;
    });
};

export const getDocumentBounds = (doc: any): Rectangle | null => {
    const view = doc?.defaultView;
    if (!view) return null;

    const x = view.screenLeft;
    const y = view.screenTop;
    const width = view.outerWidth;
    const height = view.outerHeight;

    if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        typeof width !== "number" ||
        typeof height !== "number" ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
    ) {
        return null;
    }

    return { x, y, width, height };
};

const getTreeBounds = (trees: NavigationTreeLike[], treeId: string): Rectangle | null => {
    const view =
        trees.find((tree) => tree?.id === treeId)?.m_Root?.m_element?.ownerDocument?.defaultView ??
        null;

    if (!view || view.document?.hidden) {
        return null;
    }

    return getDocumentBounds(view.document);
};

export const getDeckComponentBounds = (env?: ScreenEnvironment): DeckComponentBounds => {
    const resolved = env ?? getDefaultEnv();
    const screen = getScreenSize(resolved);
    const trees = resolved.getNavigationTrees?.() ?? [];

    const nav = getTreeBounds(trees, "MainNavMenuContainer");
    const qam = getTreeBounds(trees, "QuickAccess-NA");

    const kbHeight = getVirtualKeyboardHeight(screen);
    const virtualKeyboard = isVirtualKeyboardVisible(resolved)
        ? {
              x: 0,
              y: screen.height - kbHeight,
              width: screen.width,
              height: kbHeight,
          }
        : null;

    return {
        screen,
        nav,
        qam,
        virtualKeyboard,
    };
};

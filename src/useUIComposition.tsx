import * as DeckyUI from "@decky/ui";
import { useCallback, useEffect, useRef, useState } from "react";

export enum UIComposition {
    Hidden = 0,
    Notification = 1,
    Overlay = 2,
    Opaque = 3,
    OverlayKeyboard = 4,
}

export interface CompositionHandle {
    releaseComposition: () => void;
}

export type UseUICompositionHook = (
    composition: UIComposition,
    requestName?: string,
) => CompositionHandle | void;

export interface CompositionStateStore {
    AddMinimumCompositionStateRequest(composition: UIComposition, name: string): void;
    ChangeMinimumCompositionStateRequest(
        from: UIComposition,
        to: UIComposition,
        name: string,
    ): void;
    RemoveMinimumCompositionStateRequest(composition: UIComposition, name: string): void;
}

export interface CompositionResolverEnv {
    findVar?: (filter: (value: unknown) => boolean) => unknown;
    findModuleExport?: (filter: (value: unknown) => boolean) => unknown;
    findModuleChild?: (filter: (module: Record<string, unknown>) => unknown) => unknown;
    getCompositionStateStore?: () => CompositionStateStore | null;
    warn?: (message: string) => void;
}

export type CompositionStrategy =
    | { kind: "hook"; hook: UseUICompositionHook }
    | { kind: "store"; store: CompositionStateStore }
    | { kind: "noop" };

export const COMPOSITION_REQUEST_NAME = "PictureInPicture";

const NOOP_HANDLE: CompositionHandle = {
    releaseComposition: () => {},
};

const safeFunctionSource = (value: unknown): string | null => {
    if (typeof value !== "function") return null;
    try {
        return Function.prototype.toString.call(value);
    } catch {
        return null;
    }
};

const callsAllCompositionMethods = (source: string): boolean =>
    source.includes("AddMinimumCompositionStateRequest") &&
    source.includes("ChangeMinimumCompositionStateRequest") &&
    source.includes("RemoveMinimumCompositionStateRequest");

export const isStrictCompositionHook = (value: unknown): value is UseUICompositionHook => {
    const source = safeFunctionSource(value);
    return (
        source !== null &&
        callsAllCompositionMethods(source) &&
        !source.includes("m_mapCompositionStateRequests")
    );
};

export const isLooseCompositionHook = (value: unknown): value is UseUICompositionHook => {
    const source = safeFunctionSource(value);
    return (
        source !== null &&
        callsAllCompositionMethods(source) &&
        !/^class[\s{]/.test(source) &&
        source.length < 1500
    );
};

export const isCompositionStateStore = (value: unknown): value is CompositionStateStore => {
    if (!value || (typeof value !== "object" && typeof value !== "function")) {
        return false;
    }
    const candidate = value as Partial<CompositionStateStore>;
    return (
        typeof candidate.AddMinimumCompositionStateRequest === "function" &&
        typeof candidate.ChangeMinimumCompositionStateRequest === "function" &&
        typeof candidate.RemoveMinimumCompositionStateRequest === "function"
    );
};

const safeCall = <T,>(fn: () => T): T | undefined => {
    try {
        return fn();
    } catch {
        return undefined;
    }
};

export const getDefaultCompositionStateStore = (): CompositionStateStore | null => {
    const fromRouter = (DeckyUI.Router?.WindowStore?.GamepadUIMainWindowInstance as any)
        ?.CompositionStateStore;
    if (isCompositionStateStore(fromRouter)) {
        return fromRouter;
    }

    const fromGlobal = (globalThis as any)?.SteamUIStore?.WindowStore
        ?.GamepadUIMainWindowInstance?.CompositionStateStore;
    if (isCompositionStateStore(fromGlobal)) {
        return fromGlobal;
    }

    return null;
};

const getDefaultResolverEnv = (): CompositionResolverEnv => {
    const ui = DeckyUI as any;
    return {
        findVar: typeof ui.findVar === "function" ? ui.findVar : undefined,
        findModuleExport:
            typeof ui.findModuleExport === "function" ? ui.findModuleExport : undefined,
        findModuleChild:
            typeof ui.findModuleChild === "function" ? ui.findModuleChild : undefined,
        getCompositionStateStore: getDefaultCompositionStateStore,
        warn: (msg) => console.warn(msg),
    };
};

export const resolveCompositionStrategy = (
    env?: CompositionResolverEnv,
): CompositionStrategy => {
    const resolved = env ?? getDefaultResolverEnv();

    // 1. Decky UI 5+ / Steam Vite-ESM client exposes internal module-scope hooks via findVar.
    if (resolved.findVar) {
        const found = safeCall(() => resolved.findVar!(isStrictCompositionHook));
        if (typeof found === "function") {
            return { kind: "hook", hook: found as UseUICompositionHook };
        }
    }

    // 2. Decky 3 / Webpack Steam client exposes the hook as a module export.
    if (resolved.findModuleExport) {
        const found = safeCall(() => resolved.findModuleExport!(isStrictCompositionHook));
        if (typeof found === "function") {
            return { kind: "hook", hook: found as UseUICompositionHook };
        }
    }

    // 3. Legacy Decky findModuleChild fallback.
    if (resolved.findModuleChild) {
        const found = safeCall(() =>
            resolved.findModuleChild!((m: Record<string, unknown>) => {
                if (typeof m !== "object" || m === null) return undefined;
                for (const prop in m) {
                    if (isStrictCompositionHook(m[prop])) {
                        return m[prop];
                    }
                }
                return undefined;
            }),
        );
        if (typeof found === "function") {
            return { kind: "hook", hook: found as UseUICompositionHook };
        }
    }

    // 4. Looser hook signature match in case Steam refactors internal field names.
    if (resolved.findVar) {
        const found = safeCall(() => resolved.findVar!(isLooseCompositionHook));
        if (typeof found === "function") {
            return { kind: "hook", hook: found as UseUICompositionHook };
        }
    }

    if (resolved.findModuleExport) {
        const found = safeCall(() => resolved.findModuleExport!(isLooseCompositionHook));
        if (typeof found === "function") {
            return { kind: "hook", hook: found as UseUICompositionHook };
        }
    }

    // 5. Direct fallback to Steam's CompositionStateStore on the main window instance.
    const store = safeCall(() => resolved.getCompositionStateStore?.() ?? null);
    if (isCompositionStateStore(store)) {
        return { kind: "store", store };
    }

    return { kind: "noop" };
};

export const useStoreComposition = (
    store: CompositionStateStore | null,
    composition: UIComposition,
    requestName = COMPOSITION_REQUEST_NAME,
): CompositionHandle => {
    const activeLevelRef = useRef<UIComposition | null>(null);
    const storeRef = useRef<CompositionStateStore | null>(store);
    const [released, setReleased] = useState(false);

    storeRef.current = store;

    useEffect(() => {
        if (!store || released) {
            return;
        }

        if (activeLevelRef.current === null) {
            store.AddMinimumCompositionStateRequest(composition, requestName);
        } else if (activeLevelRef.current !== composition) {
            store.ChangeMinimumCompositionStateRequest(
                activeLevelRef.current,
                composition,
                requestName,
            );
        }

        activeLevelRef.current = composition;
    }, [store, composition, requestName, released]);

    useEffect(() => {
        return () => {
            if (storeRef.current && activeLevelRef.current !== null) {
                storeRef.current.RemoveMinimumCompositionStateRequest(
                    activeLevelRef.current,
                    requestName,
                );
                activeLevelRef.current = null;
            }
        };
    }, [requestName]);

    const releaseComposition = useCallback(() => {
        if (activeLevelRef.current === null) {
            return;
        }
        setReleased(true);
        storeRef.current?.RemoveMinimumCompositionStateRequest(
            activeLevelRef.current,
            requestName,
        );
        activeLevelRef.current = null;
    }, [requestName]);

    return { releaseComposition };
};

const NativeCompositionRequest = ({
    hook,
    composition,
}: {
    hook: UseUICompositionHook;
    composition: UIComposition;
}) => {
    hook(composition, COMPOSITION_REQUEST_NAME);
    return null;
};

const StoreCompositionRequest = ({
    store,
    composition,
}: {
    store: CompositionStateStore;
    composition: UIComposition;
}) => {
    useStoreComposition(store, composition, COMPOSITION_REQUEST_NAME);
    return null;
};

let warnedOnce = false;

export const resetCompositionWarning = (): void => {
    warnedOnce = false;
};

/**
 * Component wrapper that requests Steam UI composition cleanly while adhering
 * strictly to React's Rules of Hooks across strategy changes or lazy init.
 */
export const UICompositionProxy = ({
    composition = UIComposition.Notification,
    env,
}: {
    composition?: UIComposition;
    env?: CompositionResolverEnv;
}) => {
    const strategy = resolveCompositionStrategy(env);

    if (strategy.kind === "hook") {
        return (
            <NativeCompositionRequest
                key="native"
                hook={strategy.hook}
                composition={composition}
            />
        );
    }

    if (strategy.kind === "store") {
        return (
            <StoreCompositionRequest
                key="store"
                store={strategy.store}
                composition={composition}
            />
        );
    }

    if (!warnedOnce) {
        warnedOnce = true;
        const warn = env?.warn ?? ((msg: string) => console.warn(msg));
        warn(
            "[PictureInPicture] Steam UI composition hook/store not found; continuing without composition request.",
        );
    }

    return null;
};

/**
 * Safe hook export preserved for compatibility. Uses the direct CompositionStateStore
 * fallback (always calling the same React hooks) so it can never throw
 * `TypeError: useUIComposition is not a function` or violate React's Rules of Hooks.
 */
export const useUIComposition = (
    composition: UIComposition,
    env?: CompositionResolverEnv,
): CompositionHandle => {
    const store = safeCall(() =>
        env?.getCompositionStateStore
            ? env.getCompositionStateStore()
            : getDefaultCompositionStateStore(),
    );
    const handle = useStoreComposition(store ?? null, composition, COMPOSITION_REQUEST_NAME);
    return store ? handle : NOOP_HANDLE;
};

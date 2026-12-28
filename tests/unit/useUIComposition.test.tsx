import { render, cleanup, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    COMPOSITION_REQUEST_NAME,
    CompositionStateStore,
    isCompositionStateStore,
    isLooseCompositionHook,
    isStrictCompositionHook,
    resetCompositionWarning,
    resolveCompositionStrategy,
    UIComposition,
    UICompositionProxy,
    useUIComposition,
} from "../../src/useUIComposition";

const makeStrictNativeHook = () => {
    const calls: Array<{ composition: UIComposition; name?: string }> = [];
    const fn = function useSteamComposition(composition: UIComposition, name?: string) {
        // Contains the exact Steam hook method markers without m_mapCompositionStateRequests
        const _marker =
            "AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest";
        void _marker;
        calls.push({ composition, name });
        return { releaseComposition: () => {} };
    };
    return { fn, calls };
};

const makeManagerClass = () => {
    return class FakeCompositionManager {
        m_mapCompositionStateRequests = new Map();
        AddMinimumCompositionStateRequest() {}
        ChangeMinimumCompositionStateRequest() {}
        RemoveMinimumCompositionStateRequest() {}
    };
};

const makeMockStore = (): CompositionStateStore & {
    add: ReturnType<typeof vi.fn>;
    change: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
} => {
    const add = vi.fn();
    const change = vi.fn();
    const remove = vi.fn();
    return {
        add,
        change,
        remove,
        AddMinimumCompositionStateRequest: add,
        ChangeMinimumCompositionStateRequest: change,
        RemoveMinimumCompositionStateRequest: remove,
    };
};

describe("useUIComposition resolution & safety (unit)", () => {
    afterEach(() => {
        cleanup();
        resetCompositionWarning();
    });

    it("identifies strict hooks and rejects partial matches, manager classes, and non-functions", () => {
        const { fn } = makeStrictNativeHook();
        const Manager = makeManagerClass();
        const missingRemove = function () {
            return "AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest";
        };
        const missingChange = function () {
            return "AddMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest";
        };
        const missingAdd = function () {
            return "ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest";
        };

        expect(isStrictCompositionHook(fn)).toBe(true);
        expect(isStrictCompositionHook(Manager)).toBe(false);
        expect(isStrictCompositionHook(missingRemove)).toBe(false);
        expect(isStrictCompositionHook(missingChange)).toBe(false);
        expect(isStrictCompositionHook(missingAdd)).toBe(false);
        expect(isStrictCompositionHook(() => {})).toBe(false);
        expect(isStrictCompositionHook(null)).toBe(false);
        expect(isStrictCompositionHook({})).toBe(false);
    });

    it("identifies loose hooks while rejecting class definitions, partial matches, and huge functions", () => {
        const Manager = makeManagerClass();
        const looseWithMapRef = function smallHook() {
            return "AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest m_mapCompositionStateRequests";
        };
        const hugeFn = new Function(
            `return "${"x".repeat(1500)} AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest";`,
        );

        expect(isStrictCompositionHook(looseWithMapRef)).toBe(false);
        expect(isLooseCompositionHook(looseWithMapRef)).toBe(true);
        expect(isLooseCompositionHook(Manager)).toBe(false);
        expect(isLooseCompositionHook(hugeFn)).toBe(false);
        expect(isLooseCompositionHook(null)).toBe(false);
    });

    it("resolves loose hooks via findVar and findModuleExport when strict hooks fail", () => {
        const looseHook = function loose() {
            return "AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest m_mapCompositionStateRequests";
        };

        expect(
            resolveCompositionStrategy({
                findVar: (pred) => (pred(looseHook) ? looseHook : undefined),
                getCompositionStateStore: () => null,
            }),
        ).toEqual({ kind: "hook", hook: looseHook });

        expect(
            resolveCompositionStrategy({
                findVar: () => undefined,
                findModuleExport: (pred) => (pred(looseHook) ? looseHook : undefined),
                getCompositionStateStore: () => null,
            }),
        ).toEqual({ kind: "hook", hook: looseHook });

        // Rejects non-object/null modules cleanly in findModuleChild
        expect(
            resolveCompositionStrategy({
                findModuleChild: (filter) => filter(null as any),
                getCompositionStateStore: () => null,
            }),
        ).toEqual({ kind: "noop" });
    });

    it("validates CompositionStateStore duck-typing including function-shaped stores", () => {
        const store = makeMockStore();
        const fnStore = Object.assign(() => {}, store);
        expect(isCompositionStateStore(store)).toBe(true);
        expect(isCompositionStateStore(fnStore)).toBe(true);
        expect(isCompositionStateStore(null)).toBe(false);
        expect(isCompositionStateStore({})).toBe(false);
        expect(
            isCompositionStateStore({
                AddMinimumCompositionStateRequest: () => {},
                RemoveMinimumCompositionStateRequest: () => {},
            }),
        ).toBe(false);
        expect(
            isCompositionStateStore({
                ChangeMinimumCompositionStateRequest: () => {},
                RemoveMinimumCompositionStateRequest: () => {},
            }),
        ).toBe(false);
        expect(
            isCompositionStateStore({
                AddMinimumCompositionStateRequest: () => {},
                ChangeMinimumCompositionStateRequest: () => {},
            }),
        ).toBe(false);
    });

    it("resolves in priority order: findVar -> findModuleExport -> findModuleChild -> loose -> store -> noop", () => {
        const { fn: varHook } = makeStrictNativeHook();
        const { fn: exportHook } = makeStrictNativeHook();
        const { fn: childHook } = makeStrictNativeHook();
        const store = makeMockStore();

        // 1. Prefers findVar (Decky 4/5 + Steam Vite/ESM)
        expect(
            resolveCompositionStrategy({
                findVar: (pred) => (pred(varHook) ? varHook : undefined),
                findModuleExport: (pred) => (pred(exportHook) ? exportHook : undefined),
                getCompositionStateStore: () => store,
            }),
        ).toEqual({ kind: "hook", hook: varHook });

        // 2. Falls back to findModuleExport (Decky 3 / Webpack)
        expect(
            resolveCompositionStrategy({
                findVar: () => undefined,
                findModuleExport: (pred) => (pred(exportHook) ? exportHook : undefined),
                getCompositionStateStore: () => store,
            }),
        ).toEqual({ kind: "hook", hook: exportHook });

        // 3. Falls back to legacy findModuleChild
        expect(
            resolveCompositionStrategy({
                findModuleChild: (filter) => filter({ useComp: childHook }),
                getCompositionStateStore: () => store,
            }),
        ).toEqual({ kind: "hook", hook: childHook });

        // 4. Falls back to direct CompositionStateStore when module searches fail
        expect(
            resolveCompositionStrategy({
                findVar: () => {
                    throw new Error("findVar broke");
                },
                findModuleExport: () => undefined,
                findModuleChild: () => undefined,
                getCompositionStateStore: () => store,
            }),
        ).toEqual({ kind: "store", store });

        // 5. Falls back to safe noop when nothing exists (NEVER throws TypeError!)
        expect(
            resolveCompositionStrategy({
                findVar: () => undefined,
                findModuleExport: () => undefined,
                findModuleChild: () => undefined,
                getCompositionStateStore: () => null,
            }),
        ).toEqual({ kind: "noop" });
    });

    it("UICompositionProxy invokes native hook when found via findVar", () => {
        const { fn, calls } = makeStrictNativeHook();
        render(
            <UICompositionProxy
                composition={UIComposition.Notification}
                env={{ findVar: (pred) => (pred(fn) ? fn : undefined) }}
            />,
        );

        expect(calls).toEqual([
            { composition: UIComposition.Notification, name: COMPOSITION_REQUEST_NAME },
        ]);
    });

    it("UICompositionProxy manages Add/Change/Remove via CompositionStateStore fallback", () => {
        const store = makeMockStore();
        const env = {
            findVar: () => undefined,
            findModuleExport: () => undefined,
            findModuleChild: () => undefined,
            getCompositionStateStore: () => store,
        };

        const { rerender, unmount } = render(
            <UICompositionProxy composition={UIComposition.Notification} env={env} />,
        );
        expect(store.add).toHaveBeenCalledTimes(1);
        expect(store.add).toHaveBeenCalledWith(
            UIComposition.Notification,
            COMPOSITION_REQUEST_NAME,
        );

        rerender(<UICompositionProxy composition={UIComposition.Overlay} env={env} />);
        expect(store.change).toHaveBeenCalledTimes(1);
        expect(store.change).toHaveBeenCalledWith(
            UIComposition.Notification,
            UIComposition.Overlay,
            COMPOSITION_REQUEST_NAME,
        );

        unmount();
        expect(store.remove).toHaveBeenCalledTimes(1);
        expect(store.remove).toHaveBeenCalledWith(
            UIComposition.Overlay,
            COMPOSITION_REQUEST_NAME,
        );
    });

    it("UICompositionProxy warns once and never throws when composition APIs are completely absent", () => {
        const warn = vi.fn();
        const env = {
            findVar: () => undefined,
            findModuleExport: () => undefined,
            findModuleChild: () => undefined,
            getCompositionStateStore: () => null,
            warn,
        };

        expect(() => {
            const { rerender } = render(
                <UICompositionProxy composition={UIComposition.Notification} env={env} />,
            );
            rerender(<UICompositionProxy composition={UIComposition.Overlay} env={env} />);
        }).not.toThrow();

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain("PictureInPicture");

        // After resetting warning, it can warn once again
        resetCompositionWarning();
        render(<UICompositionProxy composition={UIComposition.Notification} env={env} />);
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it("useUIComposition returns a callable noop handle when no store is available", () => {
        let handle: { releaseComposition: () => void } | null = null;
        const NoStoreConsumer = () => {
            handle = useUIComposition(UIComposition.Notification, {
                getCompositionStateStore: () => null,
            });
            return null;
        };
        render(<NoStoreConsumer />);
        expect(typeof handle?.releaseComposition).toBe("function");
        expect(() => handle?.releaseComposition()).not.toThrow();
    });

    it("useUIComposition hook releases composition idempotently and never throws without a store", () => {
        const store = makeMockStore();
        let releaseFn: (() => void) | null = null;

        const Consumer = ({ level }: { level: UIComposition }) => {
            const { releaseComposition } = useUIComposition(level, {
                getCompositionStateStore: () => store,
            });
            releaseFn = releaseComposition;
            return null;
        };

        const { unmount } = render(<Consumer level={UIComposition.Notification} />);
        expect(store.add).toHaveBeenCalledTimes(1);

        act(() => {
            releaseFn?.();
            releaseFn?.(); // second call must be a safe no-op
        });
        expect(store.remove).toHaveBeenCalledTimes(1);

        unmount();
        // already released, must not remove twice
        expect(store.remove).toHaveBeenCalledTimes(1);
    });
});

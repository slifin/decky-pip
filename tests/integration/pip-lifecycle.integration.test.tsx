import { act, cleanup, fireEvent, render } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Shared controllable Steam / Decky mock harness
const mockState = vi.hoisted(() => ({
    screenWidth: 1348,
    screenHeight: 758,
    qamOpen: false,
    qamX: 1000,
    qamWidth: 855,
    navOpen: false,
    navWidth: 260,
    keyboardVisible: false,
    findVarImpl: undefined as ((pred: (v: unknown) => boolean) => unknown) | undefined,
    findModuleExportImpl: undefined as ((pred: (v: unknown) => boolean) => unknown) | undefined,
    findModuleChildImpl: undefined as ((pred: (m: any) => unknown) => unknown) | undefined,
    hasCompositionStore: true,
    compositionAdd: vi.fn(),
    compositionChange: vi.fn(),
    compositionRemove: vi.fn(),
    setBounds: vi.fn(),
    setVisible: vi.fn(),
    loadURL: vi.fn(),
    destroy: vi.fn(),
    showModal: vi.fn(),
    createBrowserViewCalls: 0,
    lastModalNode: null as React.ReactNode,
}));

vi.mock("@decky/ui", () => {
    const makeDoc = (hidden: boolean, x: number, y: number, width: number, height: number) => {
        const doc: any = { hidden };
        const view = {
            document: doc,
            screenLeft: x,
            screenTop: y,
            outerWidth: width,
            outerHeight: height,
        };
        doc.defaultView = view;
        return doc;
    };

    const getMainWindow = () => ({
        BrowserWindow: {
            get innerWidth() {
                return mockState.screenWidth;
            },
            get innerHeight() {
                return mockState.screenHeight;
            },
        },
        m_VirtualKeyboardManager: {
            IsShowingVirtualKeyboard: {
                get m_currentValue() {
                    return mockState.keyboardVisible;
                },
            },
        },
        get CompositionStateStore() {
            if (!mockState.hasCompositionStore) return undefined;
            return {
                AddMinimumCompositionStateRequest: mockState.compositionAdd,
                ChangeMinimumCompositionStateRequest: mockState.compositionChange,
                RemoveMinimumCompositionStateRequest: mockState.compositionRemove,
            };
        },
        CreateBrowserView: vi.fn(() => {
            mockState.createBrowserViewCalls += 1;
            return {
                LoadURL: mockState.loadURL,
                Destroy: mockState.destroy,
                GetBrowser: () => ({
                    SetVisible: mockState.setVisible,
                    SetBounds: mockState.setBounds,
                }),
            };
        }),
    });

    return {
        quickAccessMenuClasses: { Title: "title" },
        Router: {
            WindowStore: {
                get GamepadUIMainWindowInstance() {
                    return getMainWindow();
                },
            },
        },
        findVar: (pred: (v: unknown) => boolean) => mockState.findVarImpl?.(pred),
        findModuleExport: (pred: (v: unknown) => boolean) => mockState.findModuleExportImpl?.(pred),
        findModuleChild: (pred: (m: any) => unknown) => mockState.findModuleChildImpl?.(pred),
        getGamepadNavigationTrees: () => [
            {
                id: "MainNavMenuContainer",
                m_Root: {
                    m_element: {
                        ownerDocument: makeDoc(
                            !mockState.navOpen,
                            0,
                            0,
                            mockState.navWidth,
                            mockState.screenHeight,
                        ),
                    },
                },
            },
            {
                id: "QuickAccess-NA",
                m_Root: {
                    m_element: {
                        ownerDocument: makeDoc(
                            !mockState.qamOpen,
                            mockState.qamX,
                            0,
                            mockState.qamWidth,
                            mockState.screenHeight,
                        ),
                    },
                },
            },
            // Always keep a stale virtual keyboard tree to simulate real SteamOS behavior
            {
                id: "virtual keyboard",
                m_Root: {
                    m_element: {
                        ownerDocument: makeDoc(false, 0, 500, mockState.screenWidth, 258),
                    },
                },
            },
        ],
        showModal: (node: React.ReactNode) => {
            mockState.lastModalNode = node;
            mockState.showModal(node);
        },
        PanelSection: ({ children }: any) => <div>{children}</div>,
        PanelSectionRow: ({ children }: any) => <div>{children}</div>,
        Field: ({ label, description }: any) => (
            <div data-testid={`field-${label}`}>
                {label}: {description}
            </div>
        ),
        ButtonItem: ({ children, onClick, label }: any) => (
            <button data-testid={label ? `btn-${label}` : undefined} onClick={onClick}>
                {children}
            </button>
        ),
        ToggleField: ({ label, checked, onChange }: any) => (
            <label>
                {label}
                <input
                    type="checkbox"
                    aria-label={label}
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                />
            </label>
        ),
        DropdownItem: ({ label, selectedOption, rgOptions, onMenuOpened, onChange }: any) => (
            <div>
                <button data-testid="dropdown-open" onClick={() => onMenuOpened?.()}>
                    Open {label}
                </button>
                <select
                    aria-label={label}
                    value={String(selectedOption)}
                    onChange={(e) => {
                        const match = rgOptions.find(
                            (opt: any) => String(opt.data) === e.target.value,
                        );
                        if (match) onChange(match);
                    }}
                >
                    {rgOptions.map((opt: any) => (
                        <option key={opt.label} value={String(opt.data)}>
                            {opt.label}
                        </option>
                    ))}
                </select>
            </div>
        ),
        SliderField: ({ label, value, onChange, min, max, step }: any) => (
            <input
                aria-label={label}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
            />
        ),
        ConfirmModal: ({ children, onOK, onCancel }: any) => (
            <div>
                {children}
                <button onClick={onOK}>OK</button>
                <button onClick={onCancel}>Cancel</button>
            </div>
        ),
        TextField: ({ value, onChange }: any) => (
            <input aria-label="url-input" value={value} onChange={onChange} />
        ),
    };
});

import { GlobalContext } from "../../src/globalState";
import { createPluginState, STORAGE_KEY } from "../../src/persistence";
import { PipOuter } from "../../src/pip";
import { resetScreenSizeCache } from "../../src/screen";
import { resetCompositionWarning, UIComposition } from "../../src/useUIComposition";
import { Position } from "../../src/util";
import { Settings } from "../../src/settings";

const createMemoryStorage = () => {
    const map = new Map<string, string>();
    return {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => {
            map.set(k, v);
        },
        map,
    };
};

describe("Picture in Picture full plugin integration", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        resetScreenSizeCache();
        resetCompositionWarning();
        mockState.screenWidth = 1348;
        mockState.screenHeight = 758;
        mockState.qamOpen = false;
        mockState.qamX = 1000;
        mockState.qamWidth = 855;
        mockState.navOpen = false;
        mockState.keyboardVisible = false;
        mockState.findVarImpl = undefined;
        mockState.findModuleExportImpl = undefined;
        mockState.findModuleChildImpl = undefined;
        mockState.hasCompositionStore = true;
        mockState.createBrowserViewCalls = 0;
        mockState.lastModalNode = null;
        mockState.compositionAdd.mockClear();
        mockState.compositionChange.mockClear();
        mockState.compositionRemove.mockClear();
        mockState.setBounds.mockClear();
        mockState.setVisible.mockClear();
        mockState.loadURL.mockClear();
        mockState.destroy.mockClear();
        mockState.showModal.mockClear();
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it("opens on a Steam Machine 4K TV (1348x758), uses CompositionStateStore without throwing, and positions 'Right' at the TV right edge", () => {
        const storage = createMemoryStorage();
        const state = createPluginState(storage);

        const view = render(
            <GlobalContext.Provider value={state}>
                <Settings />
                <PipOuter />
            </GlobalContext.Provider>,
        );

        // Displays live Steam Machine logical resolution
        expect(view.getByTestId("field-Display").textContent).toContain("1348×758");
        // Requested Notification composition via CompositionStateStore fallback (no TypeError!)
        expect(mockState.compositionAdd).toHaveBeenCalledWith(
            UIComposition.Notification,
            "PictureInPicture",
        );
        expect(mockState.createBrowserViewCalls).toBe(1);
        expect(mockState.loadURL).toHaveBeenCalledWith("https://netflix.com");

        // Switch View dropdown to "Right"
        fireEvent.change(view.getByLabelText("View"), {
            target: { value: String(Position.Right) },
        });

        const [x, y, width, height] = mockState.setBounds.mock.calls.at(-1)!;
        // Must sit near the right edge of 1348px, NOT the old hardcoded 854px middle!
        expect(x + width).toBeGreaterThan(1250);
        expect(x + width).toBeLessThanOrEqual(1348);
        expect(Math.abs(y + height / 2 - 758 / 2)).toBeLessThanOrEqual(0.5);

        // Saved to storage
        expect(JSON.parse(storage.map.get(STORAGE_KEY)!).position).toBe(Position.Right);

        // Close button destroys browser view and releases composition
        fireEvent.click(view.getByText("Close"));
        expect(mockState.destroy).toHaveBeenCalledTimes(1);
        expect(mockState.compositionRemove).toHaveBeenCalledWith(
            UIComposition.Notification,
            "PictureInPicture",
        );
    });

    it("tucks PiP left of QAM on poll when QAM opens on a 4K TV, then snaps back to the right edge when QAM closes", () => {
        const storage = createMemoryStorage();
        const state = createPluginState(storage);

        render(
            <GlobalContext.Provider value={state}>
                <Settings />
                <PipOuter />
            </GlobalContext.Provider>,
        );

        // Initially QAM is closed -> TopRight at TV right edge
        const [xClosed, , wClosed] = mockState.setBounds.mock.calls.at(-1)!;
        expect(xClosed + wClosed).toBeGreaterThan(1250);

        // Open QAM at x=1000 with oversized outerWidth=855
        mockState.qamOpen = true;
        act(() => {
            vi.advanceTimersByTime(300);
        });

        const [xQam, , wQam] = mockState.setBounds.mock.calls.at(-1)!;
        expect(xQam + wQam).toBeLessThan(1000);

        // Close QAM -> snaps back to TV right edge
        mockState.qamOpen = false;
        act(() => {
            vi.advanceTimersByTime(300);
        });

        const [xRestored, , wRestored] = mockState.setBounds.mock.calls.at(-1)!;
        expect(xRestored + wRestored).toBeGreaterThan(1250);
    });

    it("works when Steam's native hook is discovered via Decky 5 findVar (Vite/ESM client)", () => {
        const nativeSpy = vi.fn();
        const fakeSteamHook = function useSteamComp(level: UIComposition) {
            const _m =
                "AddMinimumCompositionStateRequest ChangeMinimumCompositionStateRequest RemoveMinimumCompositionStateRequest";
            void _m;
            nativeSpy(level);
            return { releaseComposition: () => {} };
        };
        mockState.findVarImpl = (pred) => (pred(fakeSteamHook) ? fakeSteamHook : undefined);

        const state = createPluginState(createMemoryStorage());
        render(
            <GlobalContext.Provider value={state}>
                <Settings />
                <PipOuter />
            </GlobalContext.Provider>,
        );

        expect(nativeSpy).toHaveBeenCalledWith(UIComposition.Notification);
        expect(mockState.compositionAdd).not.toHaveBeenCalled();
    });

    it("never crashes even when both Steam composition hooks and CompositionStateStore are completely unavailable", () => {
        mockState.hasCompositionStore = false;
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        const state = createPluginState(createMemoryStorage());

        expect(() => {
            render(
                <GlobalContext.Provider value={state}>
                    <Settings />
                    <PipOuter />
                </GlobalContext.Provider>,
            );
        }).not.toThrow();

        expect(mockState.createBrowserViewCalls).toBe(1);
        expect(warnSpy).toHaveBeenCalled();
        warnSpy.mockRestore();
    });

    it("handles Expand toggle, URL modal editing, and dropdown visibility hiding", () => {
        const storage = createMemoryStorage();
        const state = createPluginState(storage);

        const view = render(
            <GlobalContext.Provider value={state}>
                <Settings />
                <PipOuter />
            </GlobalContext.Provider>,
        );

        // Toggle Expand on
        fireEvent.click(view.getByLabelText("Expand"));
        const [ex, ey, ew, eh] = mockState.setBounds.mock.calls.at(-1)!;
        expect(ew).toBeGreaterThan(1200);
        expect(eh).toBeGreaterThan(600);
        expect(ex).toBeGreaterThan(0);
        expect(ey).toBeGreaterThan(0);

        // Toggle Expand off -> Picture mode returns
        fireEvent.click(view.getByLabelText("Expand"));
        const [, , pw] = mockState.setBounds.mock.calls.at(-1)!;
        expect(pw).toBeLessThan(800);

        // Open dropdown hides browser view temporarily
        fireEvent.click(view.getByTestId("dropdown-open"));
        expect(mockState.setVisible).toHaveBeenLastCalledWith(false);

        // Open URL modal and submit new address
        fireEvent.click(view.getByTestId("btn-Address"));
        expect(mockState.showModal).toHaveBeenCalledTimes(1);

        const modalView = render(<>{mockState.lastModalNode}</>);
        expect(mockState.setVisible).toHaveBeenLastCalledWith(false);
        fireEvent.change(modalView.getByLabelText("url-input"), {
            target: { value: "https://youtube.com" },
        });
        fireEvent.click(modalView.getByText("OK"));

        expect(mockState.loadURL).toHaveBeenLastCalledWith("https://youtube.com");
        expect(mockState.setVisible).toHaveBeenLastCalledWith(true);
        expect(JSON.parse(storage.map.get(STORAGE_KEY)!).url).toBe("https://youtube.com");
    });
});

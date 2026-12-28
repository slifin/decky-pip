import { vi } from "vitest";

// @decky/ui evaluates Steam browser globals at import time; provide a safe default mock
// for unit/generative tests while allowing integration tests to override with their own vi.mock.
vi.mock("@decky/ui", () => ({
    Router: { WindowStore: {} },
    getGamepadNavigationTrees: () => [],
    findVar: undefined,
    findModuleExport: undefined,
    findModuleChild: undefined,
    quickAccessMenuClasses: { Title: "title" },
}));

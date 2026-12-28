# Picture in Picture (Decky Loader Plugin)

A maintained fork of [`rossimo/decky-pip`](https://github.com/rossimo/decky-pip) fixed for **Valve Steam Machine**, **4K / 1080p TVs**, and **SteamOS / Decky Loader v4+ (Vite/ESM Steam UI)**.

Watch streams or web pages in a floating Picture-in-Picture overlay while gaming in SteamOS Gaming Mode.

![Screenshot of PiP mode](picture.jpg)

![Screenshot of Expand mode](expand.jpg)

## What This Fork Fixes

1. **`TypeError: useUIComposition is not a function` crash (Decky v4+ / Vite-ESM Steam Client)**
   - Steam migrated its GamepadUI bundle to Vite/ESM where `useUIComposition` is no longer a public module export.
   - This fork uses a resilient multi-layer resolver (`findVar` → `findModuleExport` → `findModuleChild` → direct `GamepadUIMainWindowInstance.CompositionStateStore` → safe no-op fallback) wrapped in a React-Rules-of-Hooks-safe component boundary so it works on both Decky 3 and Decky 4/5 without crashing.

2. **Wrong window positioning on Steam Machine / TVs / external displays**
   - The original plugin hardcoded the Steam Deck's `854×534` logical UI box, causing positions like **Right** or **Bottom Right** to land near the middle of a TV screen.
   - Now reads the live Steam UI logical viewport (`BrowserWindow` / `m_BrowserWindow`), scales picture dimensions and margins proportionally, anchors Quick Access Menu avoidance on `qam.x` (preventing oversized QAM `outerWidth` collapse on 4K TVs), and checks Steam's `IsShowingVirtualKeyboard` state instead of stale navigation trees.

## Installing in Decky Loader

1. On your Steam Machine or Steam Deck, open **Quick Access Menu (`...`) → Decky Loader → Settings → Developer** (enable Developer Mode in General first if needed).
2. Choose **Install Plugin from URL** and paste:
   ```
   https://github.com/slifin/decky-pip/releases/latest/download/decky-pip.zip
   ```
3. Confirm installation. The **Display** row inside the plugin panel shows the live detected logical screen resolution (for example, `1348×758` on a 4K TV or `854×534` on a Steam Deck).

## Development & Testing

This repository includes four distinct testing layers:

```bash
npm install
npm run typecheck         # TypeScript strict check
npm run test:unit         # Unit tests (geometry, layout, screen detection, composition, persistence)
npm run test:generative   # Property-based & state-machine tests (fast-check)
npm run test:integration  # End-to-end React + mocked Steam GamepadUI lifecycle tests
npm run test:mutation     # Mutation testing (Stryker + Vitest runner)
npm run package           # Builds dist/index.js and creates out/decky-pip.zip
```

## License

BSD-3-Clause — see [LICENSE](LICENSE).

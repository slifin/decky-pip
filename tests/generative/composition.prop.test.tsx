import { act, cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
    CompositionStateStore,
    UIComposition,
    useStoreComposition,
} from "../../src/useUIComposition";

type Action =
    | { type: "set"; level: UIComposition }
    | { type: "release" };

const levelArb = fc.constantFrom(
    UIComposition.Hidden,
    UIComposition.Notification,
    UIComposition.Overlay,
    UIComposition.Opaque,
    UIComposition.OverlayKeyboard,
);

const actionArb: fc.Arbitrary<Action> = fc.oneof(
    { weight: 4, arbitrary: levelArb.map((level) => ({ type: "set", level })) },
    { weight: 1, arbitrary: fc.constant({ type: "release" }) },
);

describe("useStoreComposition (generative state-machine model test)", () => {
    afterEach(() => {
        cleanup();
    });

    it("matches a reference composition-request counter model and never leaks requests on unmount", () => {
        fc.assert(
            fc.property(
                levelArb,
                fc.array(actionArb, { minLength: 1, maxLength: 15 }),
                (initialLevel, actions) => {
                    // Reference counter tracking active requests per composition level
                    const activeCounts = new Map<UIComposition, number>();
                    const totalActive = () =>
                        Array.from(activeCounts.values()).reduce((sum, n) => sum + n, 0);

                    const store: CompositionStateStore = {
                        AddMinimumCompositionStateRequest(level) {
                            activeCounts.set(level, (activeCounts.get(level) ?? 0) + 1);
                        },
                        ChangeMinimumCompositionStateRequest(from, to) {
                            const prev = activeCounts.get(from) ?? 0;
                            expect(prev).toBeGreaterThanOrEqual(1);
                            activeCounts.set(from, prev - 1);
                            activeCounts.set(to, (activeCounts.get(to) ?? 0) + 1);
                        },
                        RemoveMinimumCompositionStateRequest(level) {
                            const prev = activeCounts.get(level) ?? 0;
                            expect(prev).toBeGreaterThanOrEqual(1);
                            activeCounts.set(level, prev - 1);
                        },
                    };

                    let releaseRef: (() => void) | null = null;
                    const Harness = ({ level }: { level: UIComposition }) => {
                        const { releaseComposition } = useStoreComposition(store, level);
                        releaseRef = releaseComposition;
                        return null;
                    };

                    const { rerender, unmount } = render(<Harness level={initialLevel} />);
                    let modelReleased = false;
                    let modelLevel: UIComposition | null = initialLevel;

                    expect(totalActive()).toBe(1);
                    expect(activeCounts.get(initialLevel)).toBe(1);

                    for (const action of actions) {
                        if (action.type === "set") {
                            rerender(<Harness level={action.level} />);
                            if (!modelReleased) {
                                modelLevel = action.level;
                            }
                        } else {
                            act(() => {
                                releaseRef?.();
                            });
                            modelReleased = true;
                            modelLevel = null;
                        }

                        if (modelReleased) {
                            expect(totalActive()).toBe(0);
                        } else {
                            expect(totalActive()).toBe(1);
                            expect(activeCounts.get(modelLevel!)).toBe(1);
                        }
                    }

                    unmount();
                    // Critical invariant: zero leaked composition requests after unmount!
                    expect(totalActive()).toBe(0);
                },
            ),
            { numRuns: 100 },
        );
    });
});

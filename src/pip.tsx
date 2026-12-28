import { Router } from "@decky/ui";
import isEqual from "lodash/isEqual";
import { useEffect, useState } from "react";

import { useGlobalState } from "./globalState";
import { computePipBounds } from "./layout";
import { DeckComponentBounds, getDeckComponentBounds } from "./screen";
import { UIComposition, UICompositionProxy } from "./useUIComposition";
import { ViewMode } from "./util";

interface BrowserProps {
    url: string;
    visible: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
}

const Browser = ({ url, visible, x, y, width, height }: BrowserProps) => {
    const [{ browser, view }] = useState<{ browser: any; view: any }>(() => {
        const root: any = Router.WindowStore?.GamepadUIMainWindowInstance;
        if (typeof root?.CreateBrowserView !== "function") {
            return { view: null, browser: null };
        }

        const createdView = root.CreateBrowserView("pip");
        const createdBrowser = createdView?.GetBrowser?.() ?? null;

        (window as any).pip = createdView;

        return {
            view: createdView,
            browser: createdBrowser,
        };
    });

    useEffect(() => {
        browser?.SetVisible?.(visible);
    }, [browser, visible]);

    useEffect(() => {
        view?.LoadURL?.(url);
    }, [view, url]);

    useEffect(() => {
        browser?.SetBounds?.(x, y, width, height);
    }, [browser, x, y, width, height]);

    useEffect(() => {
        return () => {
            view?.Destroy?.();
            if ((window as any).pip === view) {
                delete (window as any).pip;
            }
        };
    }, [view]);

    return <UICompositionProxy composition={UIComposition.Notification} />;
};

const useDeckComponentBounds = (): DeckComponentBounds => {
    const [state, setState] = useState<DeckComponentBounds>(() => getDeckComponentBounds());

    useEffect(() => {
        const interval = setInterval(() => {
            setState((current) => {
                const next = getDeckComponentBounds();
                return isEqual(next, current) ? current : next;
            });
        }, 250);

        return () => clearInterval(interval);
    }, []);

    return state;
};

export const Pip = () => {
    const { screen, nav, qam, virtualKeyboard } = useDeckComponentBounds();
    const [{ viewMode, position, size, url, visible, margin }] = useGlobalState();

    const bounds = computePipBounds({
        screen,
        overlays: { nav, qam, virtualKeyboard },
        viewMode,
        position,
        size,
        margin,
    });

    return <Browser url={url} visible={visible} {...bounds} />;
};

export const PipOuter = () => {
    const [{ viewMode }] = useGlobalState();

    if (viewMode === ViewMode.Closed) {
        return null;
    }

    return <Pip />;
};

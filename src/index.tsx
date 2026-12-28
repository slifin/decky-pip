import { definePlugin, routerHook } from "@decky/api";
import { quickAccessMenuClasses } from "@decky/ui";
import { FaTv } from "react-icons/fa";

import { GlobalContext } from "./globalState";
import { createPluginState } from "./persistence";
import { PipOuter } from "./pip";
import { Settings } from "./settings";

export default definePlugin(() => {
    const state = createPluginState();

    routerHook.addGlobalComponent("PictureInPicture", () => {
        return (
            <GlobalContext.Provider value={state}>
                <PipOuter />
            </GlobalContext.Provider>
        );
    });

    return {
        name: "Picture in Picture",
        titleView: (
            <div className={quickAccessMenuClasses.Title}>Picture in Picture</div>
        ),
        icon: <FaTv />,
        content: (
            <GlobalContext.Provider value={state}>
                <Settings />
            </GlobalContext.Provider>
        ),
        onDismount() {
            routerHook.removeGlobalComponent("PictureInPicture");
        },
    };
});

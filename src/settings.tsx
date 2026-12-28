import {
    ButtonItem,
    DropdownItem,
    Field,
    PanelSection,
    PanelSectionRow,
    SliderField,
    ToggleField,
    showModal,
} from "@decky/ui";
import { useEffect, useState } from "react";
import { FaEdit } from "react-icons/fa";

import { useGlobalState } from "./globalState";
import { getScreenSize } from "./screen";
import { UrlModalWithState } from "./urlModal";
import {
    MAX_MARGIN,
    MAX_SIZE,
    MIN_MARGIN,
    MIN_SIZE,
    Position,
    Size,
    ViewMode,
} from "./util";

export const Settings = () => {
    const [{ viewMode, position, margin, url, size }, setGlobalState, stateContext] =
        useGlobalState();
    const [screen, setScreen] = useState<Size>(() => getScreenSize());

    useEffect(() => {
        setScreen(getScreenSize());
        setGlobalState((state) => ({
            ...state,
            visible: true,
            viewMode:
                state.viewMode === ViewMode.Closed ? ViewMode.Picture : state.viewMode,
        }));
    }, []);

    const positionOptions = [
        { label: "Top Left", data: Position.TopLeft },
        { label: "Top", data: Position.Top },
        { label: "Top Right", data: Position.TopRight },
        { label: "Right", data: Position.Right },
        { label: "Bottom Right", data: Position.BottomRight },
        { label: "Bottom", data: Position.Bottom },
        { label: "Bottom Left", data: Position.BottomLeft },
        { label: "Left", data: Position.Left },
    ];

    return (
        <PanelSection>
            {viewMode === ViewMode.Closed && (
                <PanelSectionRow>
                    <ButtonItem
                        bottomSeparator="none"
                        layout="below"
                        onClick={() =>
                            setGlobalState((state) => ({
                                ...state,
                                viewMode: ViewMode.Picture,
                            }))
                        }
                    >
                        Open
                    </ButtonItem>
                </PanelSectionRow>
            )}
            {viewMode !== ViewMode.Closed && (
                <>
                    <PanelSectionRow>
                        <ButtonItem
                            label="Address"
                            layout="below"
                            onClick={() =>
                                showModal(<UrlModalWithState value={stateContext} />)
                            }
                        >
                            <div style={{ display: "flex" }}>
                                <FaEdit />
                                &nbsp;&nbsp;
                                <div
                                    style={{
                                        maxWidth: 180,
                                        textOverflow: "ellipsis",
                                        overflow: "hidden",
                                    }}
                                >
                                    {url}
                                </div>
                            </div>
                        </ButtonItem>
                    </PanelSectionRow>
                    <PanelSectionRow>
                        <ToggleField
                            label="Expand"
                            checked={viewMode === ViewMode.Expand}
                            onChange={(checked) => {
                                setGlobalState((state) => ({
                                    ...state,
                                    viewMode: checked
                                        ? ViewMode.Expand
                                        : ViewMode.Picture,
                                }));
                            }}
                        />
                    </PanelSectionRow>
                </>
            )}
            {viewMode === ViewMode.Picture && (
                <>
                    <PanelSectionRow>
                        <DropdownItem
                            label="View"
                            selectedOption={position}
                            rgOptions={positionOptions}
                            onMenuOpened={() =>
                                setGlobalState((state) => ({
                                    ...state,
                                    visible: false,
                                }))
                            }
                            onChange={(option) =>
                                setGlobalState((state) => ({
                                    ...state,
                                    visible: true,
                                    position: option.data,
                                    viewMode: ViewMode.Picture,
                                }))
                            }
                        />
                    </PanelSectionRow>
                    <PanelSectionRow>
                        <SliderField
                            label="Size"
                            value={size}
                            onChange={(nextSize) =>
                                setGlobalState((state) => ({
                                    ...state,
                                    size: nextSize,
                                    visible: true,
                                    viewMode: ViewMode.Picture,
                                }))
                            }
                            min={MIN_SIZE}
                            max={MAX_SIZE}
                            step={0.15}
                            notchCount={3}
                            notchTicksVisible={true}
                            notchLabels={[
                                { label: "S", notchIndex: 0, value: MIN_SIZE },
                                { label: "M", notchIndex: 1, value: 1 },
                                { label: "L", notchIndex: 2, value: MAX_SIZE },
                            ]}
                        />
                    </PanelSectionRow>
                    <PanelSectionRow>
                        <SliderField
                            label="Margin"
                            value={margin}
                            onChange={(nextMargin) =>
                                setGlobalState((state) => ({
                                    ...state,
                                    margin: nextMargin,
                                    visible: true,
                                    viewMode: ViewMode.Picture,
                                }))
                            }
                            min={MIN_MARGIN}
                            max={MAX_MARGIN}
                            step={15}
                            notchCount={3}
                            notchTicksVisible={true}
                            notchLabels={[
                                { label: "S", notchIndex: 0, value: MIN_MARGIN },
                                { label: "M", notchIndex: 1, value: 30 },
                                { label: "L", notchIndex: 2, value: MAX_MARGIN },
                            ]}
                        />
                    </PanelSectionRow>
                </>
            )}
            <PanelSectionRow>
                <Field label="Display" description={`${screen.width}×${screen.height}`} />
            </PanelSectionRow>
            {viewMode !== ViewMode.Closed && (
                <PanelSectionRow>
                    <ButtonItem
                        bottomSeparator="none"
                        layout="below"
                        onClick={() =>
                            setGlobalState((state) => ({
                                ...state,
                                viewMode: ViewMode.Closed,
                            }))
                        }
                    >
                        Close
                    </ButtonItem>
                </PanelSectionRow>
            )}
        </PanelSection>
    );
};

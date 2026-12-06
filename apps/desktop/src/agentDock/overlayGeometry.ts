import {
  AGENT_DOCK_FOLLOW_MAIN_DISPLAY_ID,
  type AgentDockEdge,
  type DesktopDisplayBounds,
  type DesktopDisplayInfo,
} from "@t3tools/contracts";

export const AGENT_DOCK_OVERLAY_WIDTH = 520;

export interface OverlayDisplayCandidate extends DesktopDisplayInfo {
  readonly workArea: DesktopDisplayBounds;
}

export function resolveAgentDockDisplay(input: {
  readonly displays: readonly OverlayDisplayCandidate[];
  readonly preferredDisplayId: string;
  readonly mainWindowDisplayId: string | null;
}): OverlayDisplayCandidate | null {
  if (input.displays.length === 0) return null;

  if (input.preferredDisplayId && input.preferredDisplayId !== AGENT_DOCK_FOLLOW_MAIN_DISPLAY_ID) {
    const matched = input.displays.find((display) => display.id === input.preferredDisplayId);
    if (matched) return matched;
  }

  if (input.mainWindowDisplayId !== null) {
    const mainDisplay = input.displays.find((display) => display.id === input.mainWindowDisplayId);
    if (mainDisplay) return mainDisplay;
  }

  return input.displays.find((display) => display.primary) ?? input.displays[0] ?? null;
}

export function computeAgentDockOverlayBounds(input: {
  readonly workArea: DesktopDisplayBounds;
  readonly edge: AgentDockEdge;
  readonly width?: number;
}): DesktopDisplayBounds {
  const width = Math.min(
    input.width ?? AGENT_DOCK_OVERLAY_WIDTH,
    Math.max(240, input.workArea.width),
  );
  const x =
    input.edge === "left"
      ? input.workArea.x
      : input.workArea.x + Math.max(0, input.workArea.width - width);
  return {
    x: Math.round(x),
    y: Math.round(input.workArea.y),
    width: Math.round(width),
    height: Math.round(input.workArea.height),
  };
}

import { Platform, type ViewStyle } from "react-native";

interface ShadowSpec {
  /** Android's elevation, which is the whole of the shadow there. */
  elevation: number;
  /** How far the shadow falls below the view. */
  offsetY: number;
  /** Its blur. */
  radius: number;
  opacity: number;
  color?: string;
}

/**
 * A drop shadow, written the way each platform wants it.
 *
 * A browser takes one CSS `boxShadow`; React Native Web warns about the
 * separate `shadow*` props and will stop reading them. The phone keeps exactly
 * the props it always had — Android draws `elevation` and ignores the rest —
 * so moving a component to this helper changes nothing on a device.
 */
export function dropShadow({ elevation, offsetY, radius, opacity, color = "#000000" }: ShadowSpec): ViewStyle {
  if (Platform.OS === "web") {
    return opacity > 0 ? { boxShadow: `0px ${offsetY}px ${radius}px ${withAlpha(color, opacity)}` } : {};
  }
  return {
    elevation,
    shadowColor: color,
    shadowOpacity: opacity,
    shadowRadius: radius,
    shadowOffset: { width: 0, height: offsetY },
  };
}

/** The shadow every dialog card casts over its scrim. */
export const DIALOG_SHADOW = dropShadow({ elevation: 8, offsetY: 6, radius: 16, opacity: 0.2 });

/** A card floating on a desktop page, larger and softer than a dialog's. */
export const DESKTOP_CARD_SHADOW = dropShadow({ elevation: 0, offsetY: 12, radius: 32, opacity: 0.25 });

/** `#rrggbb` plus an opacity, as an `rgba()` CSS understands. */
function withAlpha(hex: string, opacity: number): string {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!match) return `rgba(0, 0, 0, ${opacity})`;
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

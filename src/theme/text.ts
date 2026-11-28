import { Platform, type TextStyle } from "react-native";

/*
 * Text behaviour the two platforms disagree about by default: zoom on focus
 * in a browser, and where a long word may break.
 */

/**
 * The text size of an input in a browser, so focusing it does not zoom.
 *
 * Safari on an iPhone zooms the whole page into any text field whose font is
 * smaller than 16 px, and leaves it zoomed after the keyboard closes — the
 * single most "this is a website, not an app" thing a web app can do. The app's
 * body size is 15, so a browser gets 16 for inputs only; the phone app, which
 * has no such zoom, keeps the body size. Applied after the input's own type.
 */
export const INPUT_NO_ZOOM: TextStyle | null = Platform.OS === "web" ? { fontSize: 16 } : null;

/**
 * Lets a long word break with a hyphen instead of anywhere at all.
 *
 * A class name in a narrow day column — "Mathematics", "Datenbanken" — is wider
 * than the column, and without this both platforms split it wherever the line
 * runs out ("Mathemati / cs"). Hyphenated, it reads as one word. A browser
 * needs the page's language for its dictionary, which `I18nProvider` sets.
 * Spread onto the `Text` as props (Android) and applied as a style (web).
 */
export const HYPHENATE_TEXT = {
  android_hyphenationFrequency: "normal",
} as const;
export const HYPHENATE_STYLE: TextStyle | null =
  Platform.OS === "web" ? ({ hyphens: "auto", WebkitHyphens: "auto" } as unknown as TextStyle) : null;

import { router, type Href } from "expo-router";

/**
 * Back, or — when there is nothing to go back to — up to `parent`.
 *
 * Inside the app every screen has the one that opened it underneath. In a
 * browser it may not: a reloaded page, a bookmark, or an address typed or
 * pasted into a new tab starts with that screen alone on the stack, and a bare
 * `router.back()` there does nothing at all — a back arrow that cannot be
 * pressed. So each screen names its parent, and going back from a screen that
 * was opened directly replaces it with that parent instead.
 */
export function goBack(parent: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(parent);
}

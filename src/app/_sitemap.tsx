import { Redirect } from "expo-router";

/**
 * Expo Router's built-in route list, replaced: it is a development aid, and a
 * hosted web app should not publish an index of its screens. Anyone who opens
 * it lands in the app instead.
 */
export default function Sitemap() {
  return <Redirect href="/" />;
}

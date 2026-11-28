import type { PropsWithChildren } from "react";
import { ScrollViewStyleReset } from "expo-router/html";

import { darkColors, lightColors } from "@/theme/tokens";

/** Where the web app is hosted, if this build knows — for absolute preview URLs. */
const WEB_URL = process.env.EXPO_PUBLIC_TEMELO_WEB_URL?.trim().replace(/\/+$/, "");
const DESCRIPTION = "A timetable for school and university, kept on your device.";

/**
 * The HTML page every web route is rendered into (static rendering only; it
 * runs in Node at build time and never in the browser).
 *
 * What the default page lacks, and the web app needs to stand in for an iPhone
 * app:
 *
 *  - `viewport-fit=cover`, so a notched iPhone reports its safe-area insets and
 *    the app's `SafeAreaView`s keep clear of the notch and the home indicator;
 *  - the theme colour the browser paints its own bars with, light and dark;
 *  - "Add to Home Screen": a web app manifest, the iPhone's home-screen icon
 *    and title, and standalone display, so it opens full screen like an app;
 *  - a title and a description, which is also what a chat shows when a share
 *    link is pasted into it.
 *
 * The language attribute is the default; the app sets it to the language it
 * is actually drawn in once it starts (`I18nProvider`).
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {/* No <title> here: the router's head manager writes one into every
            page (see the root layout), and a second would be ignored. */}
        <meta name="description" content={DESCRIPTION} />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={lightColors.headerBackground} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={darkColors.headerBackground} />

        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Temelo" />
        {/* Not "black-translucent": its status-bar text is always white, which
            would vanish over the light scheme's white header. */}
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />

        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Temelo" />
        <meta property="og:title" content="Temelo" />
        <meta property="og:description" content={DESCRIPTION} />
        {WEB_URL ? <meta property="og:image" content={`${WEB_URL}/icons/icon-512.png`} /> : null}

        <ScrollViewStyleReset />
        {/* The page behind the app: the right colour before the first frame
            and under the browser's overscroll, in either scheme. */}
        <style
          dangerouslySetInnerHTML={{
            __html: `html,body{background-color:${lightColors.background}}@media (prefers-color-scheme: dark){html,body{background-color:${darkColors.background}}}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

import Head from "expo-router/head";

const APP_NAME = "Temelo";

/**
 * Names the browser tab after the screen it is drawn in: "Timetables · Temelo",
 * or just "Temelo" for the week itself (`title` omitted).
 *
 * The router's `Head` follows focus, so closing a screen hands the tab back to
 * the one underneath, and static rendering writes the same title into each
 * page's HTML — which is also what a chat shows for a pasted link. It draws
 * nothing, and on a phone it is nothing at all.
 */
export function DocumentTitle({ title }: { title?: string }) {
  return (
    <Head>
      <title>{title ? `${title} · ${APP_NAME}` : APP_NAME}</title>
    </Head>
  );
}

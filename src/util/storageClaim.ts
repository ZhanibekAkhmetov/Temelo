/**
 * Claiming the device's storage before the database is opened.
 *
 * On a phone there is nothing to claim: the app is one process and the
 * database file is its own. The question only exists in a browser, where the
 * same app can be open in several tabs at once — see `storageClaim.web.ts`,
 * which Metro picks for the web build. This file is what native builds and the
 * Node tests get.
 */

export type StorageClaim =
  | { ok: true }
  /** Another tab or window of this app already holds the database. */
  | { ok: false; kind: "inUse" };

/** Always succeeds: a native app is the only thing that opens its database. */
export async function claimStorageAsync(): Promise<StorageClaim> {
  return { ok: true };
}

/**
 * Registers what hands this app's database to a newer tab that asks for it:
 * stop taking changes, finish the queued writes, close the database. Once the
 * returned promise settles the tab lets go (in a browser, by reloading — the
 * only thing that releases the database's file handles). Returns a function
 * that unregisters it.
 *
 * Only a browser has other tabs (`storageClaim.web.ts`); on a phone nothing
 * ever asks, and `prepare` is never called.
 */
export function onStorageRequested(prepare: () => Promise<void>): () => void {
  void prepare;
  return () => {};
}

/**
 * Starts the app again from scratch. Only meaningful in a browser, where a
 * reload is how a tab takes the app back from another tab (it asks again, and
 * the other tab hands the database over); never offered on a phone.
 */
export function reloadApp(): void {}

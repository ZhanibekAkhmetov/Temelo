/**
 * The web build's storage claim: one tab at a time — the newest.
 *
 * `expo-sqlite` keeps the web database in the Origin Private File System,
 * through file handles a browser grants to one holder at a time. A second tab
 * that tried to open the database would therefore fail outright — and the app's
 * answer to a database that will not open is to carry on in memory, which in a
 * second tab would mean edits that look saved and vanish with the tab.
 *
 * So a tab claims a Web Lock before the database is opened. A tab that finds
 * the lock taken does not give up: it asks the tab holding it, over a
 * BroadcastChannel, to hand the database over, and waits.
 *
 * Handing over is: stop taking changes, finish the queued writes and close the
 * database (`onStorageRequested`, wired up by `AppStateContext`), then reload.
 * The reload is not a shortcut. `expo-sqlite`'s worker keeps its file handles
 * for as long as it lives — closing the database does not release them — and
 * the app cannot stop that worker; unloading the page does, and takes the lock
 * with it. The reloaded tab remembers (in its own `sessionStorage`) that it
 * gave the app away: it does not claim the database again but tells the new
 * holder the files are free (`handover-done`), and shows where the app went
 * with a button to take it back. Taking it back is the same thing in reverse:
 * forget the handover, reload, ask.
 *
 * The new tab opens the database only once the lock is its own *and* the old
 * tab's reloaded page has said so — a database opened while the old worker
 * still held its handles would fail, and `expo-sqlite` does not recover from
 * that within the page. If the message never comes (the old tab was closed
 * instead, say), it opens after `WAIT_FOR_RELEASE_MS`.
 *
 * Why the newest tab wins: the usual way into a second tab is a link — a
 * shared timetable opened from a chat while Temelo is already open somewhere —
 * and the tab the user just opened is the one they are looking at. Refusing it
 * (milestones 14.1–14.8) made share links fail for exactly the people already
 * using the app.
 *
 * A holder that never answers — frozen, or still starting up — is waited for
 * `WAIT_FOR_HANDOVER_MS`, asking again every `ASK_EVERY_MS` so that one still
 * starting hears a request sent once it is ready. Past that the new tab is
 * told the storage is in use, as before.
 *
 * The same first claim asks the browser to keep the storage
 * (`navigator.storage.persist()`), so that a timetable is not evicted to make
 * room for other sites' caches. The browser may decline; the app works either
 * way, which is why it is not awaited or reported.
 */

import type * as Native from "@/util/storageClaim";

export type { StorageClaim } from "@/util/storageClaim";

/** Shared by every tab of this origin; the name is all a Web Lock has. */
const LOCK_NAME = "temelo:database";
/** Where tabs negotiate the handover. */
const CHANNEL_NAME = "temelo:database";
/** This tab gave the app to another one; kept across its reload, per tab. */
const HANDED_OVER_KEY = "temelo:handed-over";
const ASK_EVERY_MS = 500;
const WAIT_FOR_HANDOVER_MS = 8_000;
const WAIT_FOR_RELEASE_MS = 4_000;

type HandoverMessage = { type: "handover-request" } | { type: "handover-done" };

/**
 * Memoized, because a failed bootstrap may retry and must not find that it is
 * itself the tab holding the lock.
 */
let claim: Promise<Native.StorageClaim> | null = null;
/** Set while this tab holds the lock. */
let holding = false;
/** What closes this tab's database before it hands over; set once it is open. */
let prepareHandover: (() => Promise<void>) | null = null;
let handingOver = false;
/** Resolved when the previous holder's reloaded page says its files are free. */
let releasedByPreviousHolder: (() => void) | null = null;
let channel: BroadcastChannel | null = null;

function requestPersistence(): void {
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    // Not offered by this browser; nothing to do.
  }
}

function session(action: (storage: Storage) => void): void {
  try {
    action(window.sessionStorage);
  } catch {
    // Storage blocked: the handover still works, minus remembering it.
  }
}

function wasHandedOver(): boolean {
  let handedOver = false;
  session((storage) => {
    handedOver = storage.getItem(HANDED_OVER_KEY) === "1";
  });
  return handedOver;
}

function post(message: HandoverMessage): void {
  openChannel()?.postMessage(message);
}

function openChannel(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel !== "function") return channel;
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<HandoverMessage>) => {
    if (event.data?.type === "handover-request") void handOver();
    if (event.data?.type === "handover-done") releasedByPreviousHolder?.();
  };
  return channel;
}

/**
 * Gives the database to the tab that asked. Only a tab that holds the lock and
 * has a database to close answers: one still starting up says nothing, and is
 * asked again until it can.
 */
async function handOver(): Promise<void> {
  if (!holding || !prepareHandover || handingOver) return;
  handingOver = true;
  try {
    await prepareHandover();
  } finally {
    session((storage) => storage.setItem(HANDED_OVER_KEY, "1"));
    // Unloading is what releases the worker's file handles, and the lock.
    window.location.reload();
  }
}

/** The lock's callback once granted: held for as long as the page lives. */
function hold(): Promise<never> {
  holding = true;
  openChannel();
  return new Promise<never>(() => {});
}

function waitForHandover(resolve: (claim: Native.StorageClaim) => void): void {
  const released = new Promise<void>((done) => {
    releasedByPreviousHolder = done;
  });
  const giveUp = new AbortController();
  const ask = () => post({ type: "handover-request" });
  const interval = setInterval(ask, ASK_EVERY_MS);
  const timeout = setTimeout(() => giveUp.abort(), WAIT_FOR_HANDOVER_MS);
  const stop = () => {
    clearInterval(interval);
    clearTimeout(timeout);
  };
  ask();
  navigator.locks
    .request(LOCK_NAME, { signal: giveUp.signal }, async () => {
      stop();
      await Promise.race([released, new Promise((done) => setTimeout(done, WAIT_FOR_RELEASE_MS))]);
      releasedByPreviousHolder = null;
      resolve({ ok: true });
      return hold();
    })
    .catch(() => {
      // Aborted: nobody handed it over in time.
      stop();
      resolve({ ok: false, kind: "inUse" });
    });
}

function acquire(): Promise<Native.StorageClaim> {
  // Without Web Locks (very old browsers, or a page served over plain HTTP to
  // another machine) there is no way to ask, so the claim succeeds — and a
  // second tab would meet the database's own refusal instead.
  if (typeof navigator.locks?.request !== "function") return Promise.resolve({ ok: true });

  return new Promise((resolve) => {
    navigator.locks
      .request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (!lock) {
          waitForHandover(resolve);
          return undefined;
        }
        resolve({ ok: true });
        return hold();
      })
      .catch(() => resolve({ ok: true }));
  });
}

export const claimStorageAsync: typeof Native.claimStorageAsync = () => {
  if (!claim) {
    if (wasHandedOver()) {
      // This page is the reload of a tab that gave the app away: its old page
      // and that page's file handles are gone, so tell the new holder, and
      // stay out of the database until asked to take it back.
      post({ type: "handover-done" });
      claim = Promise.resolve({ ok: false, kind: "inUse" });
    } else {
      requestPersistence();
      claim = acquire();
    }
  }
  return claim;
};

export const onStorageRequested: typeof Native.onStorageRequested = (prepare) => {
  prepareHandover = prepare;
  return () => {
    if (prepareHandover === prepare) prepareHandover = null;
  };
};

export const reloadApp: typeof Native.reloadApp = () => {
  // Taking the app back: forget the handover, and the reload asks for it.
  session((storage) => storage.removeItem(HANDED_OVER_KEY));
  window.location.reload();
};

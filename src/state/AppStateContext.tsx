import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SQLiteDatabase } from "expo-sqlite";

import { nextClassColorId } from "@/domain/classColor";
import { applyClassEditScope, type ClassEditDraft, type EditScope } from "@/domain/classEdit";
import {
  findOccurrenceConflict,
  findPlacementConflict,
  overlapRefusal,
  sameOccupancy,
  type OverlapOptions,
  type PlacementCandidate,
} from "@/domain/conflict";
import { isIsoDateBeforeOrEqual, isValidIsoDate } from "@/domain/date";
import { domainError, type DomainError } from "@/domain/errors";
import { createId } from "@/domain/id";
import { isOnOrAfterTimetableStart, type Occurrence } from "@/domain/occurrence";
import { seriesRangeMovedTo } from "@/domain/recurrence";
import type { ReminderMinutes } from "@/domain/reminder";
import { generateTimeSlots } from "@/domain/time";
import { normalizeVisibleWeekdays, sameWeekdays, type Weekday } from "@/domain/week";
import type { LanguagePreference } from "@/i18n/language";
import type { AppearancePreference } from "@/theme/appearance";
import { DEFAULT_SETTINGS, timetableStartDateFrom } from "@/state/defaults";
import { createSampleTimetable } from "@/state/sampleTimetable";
import { bootstrapStorage, StorageInUseError } from "@/storage/bootstrap";
import { onStorageRequested } from "@/util/storageClaim";
import { readStorageReport as readStorageReport_, type StorageReport } from "@/storage/diagnostics";
import { buildTimetableSnapshot, timetableSettingsOf, type TimetableSnapshot } from "@/storage/snapshot";
import {
  archiveActiveTimetable,
  countArchivedTimetables,
  createTimetable,
  deleteAllTimetableData,
  deleteArchivedTimetable,
  importTimetableSnapshot,
  listArchivedTimetables,
  listTimetableNames,
  normalizeTimetableName,
  readArchivedSnapshotRow,
  renameArchivedTimetable,
  restoreArchivedTimetable,
  type ArchivedTimetableSummary,
  type ImportDestination,
  type LifecycleFailure,
  type NewTimetableInput,
} from "@/storage/timetableLifecycle";
import { saveTimetable, type PersistedTimetable } from "@/storage/timetableRepository";
import type {
  Course,
  GridOrientation,
  OccurrenceException,
  Placement,
  RecurrenceType,
  Settings,
  TimeSlot,
  Timetable,
} from "@/types/models";

export interface AppState {
  settings: Settings;
  /**
   * The active timetable, or null when there is none.
   *
   * Null is a real, reachable state — the user archived their only timetable —
   * and every screen that draws timetable data has to answer for it. It is not
   * a loading state: `hydrated` is what says whether storage has answered.
   */
  timetable: Timetable | null;
  timeSlots: TimeSlot[];
  courses: Course[];
  placements: Placement[];
  /** Single occurrences that step out of line with their series. */
  exceptions: OccurrenceException[];
}

/**
 * `overlapWith` is present only when the action stopped because it would
 * overlap another class — the one refusal the user may overrule by repeating
 * the action with `allowOverlap`. It names the class in the way.
 */
export type ActionResult = { ok: true } | { ok: false; error: DomainError; overlapWith?: string };

/**
 * The result of a lifecycle operation — create, archive, restore, delete.
 *
 * The same shape as `ActionResult` so callers do not have to learn a second
 * one, with the storage failures translated into the app's own error keys on
 * the way out. That translation is here rather than in storage because a
 * `DomainError` carries a translation key, and storage has no business knowing
 * the app has languages. Never an overlap: a lifecycle swap places no class.
 */
export type LifecycleActionResult = { ok: true } | { ok: false; error: DomainError };

/**
 * A lifecycle operation's result: `ActionResult` with whatever the successful
 * branch has to say for itself.
 *
 * Almost every one of them says nothing — archiving, restoring and deleting
 * either happened or did not, and the app reads the new state from `state`
 * rather than from a return value. Import is the exception: the caller has to
 * navigate somewhere, and *where* depends on whether the timetable became the
 * active one or joined the archive, which only the transaction knows. So the
 * payload is a type parameter rather than a second result type, and the
 * failure branch stays identical across all of them.
 */
export type LifecycleOutcome<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: DomainError };

/**
 * A snapshot asked for by a screen that is about to write it to a file.
 *
 * The snapshot rather than the file: this layer owns the database and the app's
 * state, and `storage/timetableFile` owns what a `.temelo` looks like. Keeping
 * the two apart is what stops a second idea of the format growing here.
 */
export type SnapshotResult =
  | { ok: true; snapshot: TimetableSnapshot }
  | { ok: false; error: DomainError };

/** Where an imported timetable landed, or why it did not land at all. */
export type ImportActionResult = LifecycleOutcome<{
  destination: ImportDestination;
  /** The local id it was given — never the one the file carried. */
  timetableId: string;
}>;

/**
 * Whether what the user is looking at has actually reached the disk.
 *
 * Storage used to report only one thing — whether the database could be
 * *opened* — and a database that opens perfectly well can still refuse every
 * write. That gap is exactly how a session can look saved and come back empty,
 * so the outcome of the writes themselves is tracked too, and surfaced.
 */
export interface PersistenceStatus {
  /** Null until the first write has been attempted this launch. */
  lastWriteOk: boolean | null;
  lastWriteAt: number | null;
  /** The SQLite message from the most recent failure, verbatim. */
  lastError: string | null;
  failureCount: number;
  /** Write attempts settled this launch, successful or not. */
  writeCount: number;
}

const INITIAL_PERSISTENCE: PersistenceStatus = {
  lastWriteOk: null,
  lastWriteAt: null,
  lastError: null,
  failureCount: 0,
  writeCount: 0,
};

export interface AcademicDayConfigInput {
  academicDayStart: string;
  defaultLessonDurationMinutes: number;
  defaultBreakDurationMinutes: number;
  slotCount: number;
}

/**
 * Everything the creation flow collects, in the order it collects it.
 *
 * A start date and no end date: a timetable begins somewhere, and nothing in
 * it stops.
 */
export interface CreateTimetableInput {
  /** May be blank: a name is then chosen when the timetable is created. */
  name: string;
  /**
   * The word a blank name is built from, in the user's language — "Timetable",
   * "Расписание", "Stundenplan". Passed in because storage has no languages.
   */
  defaultName: string;
  /** ISO date; anything that is not a real date falls back to this week's Monday. */
  startDate: string;
  /** Which days the new timetable shows; at least one. */
  visibleWeekdays: Weekday[];
  academicDay: AcademicDayConfigInput;
}

export interface UpsertPlacementInput {
  placementId?: string;
  weekday: Weekday;
  timeSlotId: string;
  /** Consecutive periods occupied; defaults to a single period. */
  slotSpan?: number;
  name: string;
  room: string;
  teacher: string;
  notes: string;
  /** Palette id; omitted lets a brand-new class take the next colour in turn. */
  appearanceId?: string;
  recurrenceType: RecurrenceType;
  startsOn: string;
  endsOn: string;
  /**
   * Whether the series reaches back to the timetable's start — true unless the
   * user chose its start date. Ignored for a one-off.
   */
  startsWithTimetable: boolean;
  /** Lead time before the class starts, or null for no reminder. */
  reminderMinutes: ReminderMinutes;
}

/** A drag or resize in the grid: position only, nothing else changes. */
export interface MovePlacementInput {
  placementId: string;
  weekday: Weekday;
  timeSlotId: string;
  slotSpan: number;
  /** Date the dragged occurrence has in its series — where the move starts. */
  occurrenceDate: string;
  /**
   * Destination date in the week the drag happened in. Together with
   * `occurrenceDate` this is how far the series moves, which is what keeps
   * an every-two-week class on its own half of the fortnight.
   */
  date: string;
}

/** A drag or resize judged on one date only: one occurrence, or a new range. */
export interface OccurrencePositionInput {
  /** null while the range is not a class yet. */
  occurrenceId: string | null;
  date: string;
  timeSlotId: string;
  slotSpan: number;
}

interface AppStateContextValue {
  state: AppState;
  /**
   * False until the stored timetable has been read back. Nothing that
   * renders app data may run before this is true — see `BootGate`.
   */
  hydrated: boolean;
  /**
   * Set when storage could not be opened at all. The app still runs, in
   * memory only, rather than refusing to start; the message is for
   * development and for deciding whether to warn the user.
   */
  storageError: string | null;
  /**
   * True when another browser tab of this app holds the database. Unlike
   * `storageError` the app does *not* carry on in memory — edits made here
   * would be lost — so `BootGate` draws only a notice. Never true on a phone.
   */
  storageInUse: boolean;
  /**
   * Whether writes are actually landing. A screen that tells the user their
   * change was saved has to consult this, not merely the fact that the action
   * passed its validation.
   */
  persistence: PersistenceStatus;
  /** Development only: what the database on this device really looks like. */
  readStorageReport: () => Promise<StorageReport | null>;
  /**
   * Which days the active timetable shows. Presentation only — nothing about a
   * class on a hidden day changes. Refuses an empty set.
   */
  setVisibleWeekdays: (input: { visibleWeekdays: Weekday[] }) => ActionResult;
  setGridOrientation: (input: { gridOrientation: GridOrientation }) => void;
  /**
   * Light, dark or follow-the-device. Applied the moment it is called —
   * there is no draft and no "Save changes" between the tap and the theme,
   * because an appearance choice is its own confirmation.
   */
  setAppearancePreference: (input: { appearancePreference: AppearancePreference }) => void;
  /** The UI language, applied immediately for the same reason. */
  setLanguagePreference: (input: { languagePreference: LanguagePreference }) => void;
  /**
   * The reminder newly created classes start with. Existing classes keep
   * whatever they were given, so this is never retroactive.
   */
  setDefaultReminder: (input: { reminderMinutes: ReminderMinutes }) => void;
  setAcademicDayConfig: (input: AcademicDayConfigInput) => ActionResult;
  /**
   * Renames the active timetable.
   *
   * An ordinary state change, not a lifecycle operation: one field of one
   * record, saved by the same diff as everything else.
   */
  renameActiveTimetable: (input: { name: string }) => ActionResult;
  /**
   * Moves the active timetable's start date.
   *
   * An ordinary state change like the rename, and deliberately nothing more:
   * no placement, exception or series anchor is touched. Later hides what is
   * before it; earlier extends every series that starts with the timetable
   * into the newly included weeks, on its own parity. Nothing is deleted, so
   * moving it back and forth always comes back to the same timetable.
   */
  setTimetableStartDate: (input: { startDate: string }) => ActionResult;
  /**
   * Creates a timetable, makes it active, and archives whatever was active
   * before — in one storage transaction.
   *
   * Nothing happens to the current timetable until this succeeds, which is
   * exactly what the flow promises the user: abandoning the setup leaves them
   * where they were, because abandoning it means never calling this.
   */
  createNewTimetable: (input: CreateTimetableInput) => Promise<LifecycleActionResult>;
  /** Archives the active timetable, leaving none active. */
  archiveCurrentTimetable: () => Promise<LifecycleActionResult>;
  /** Makes an archived timetable active, archiving the current one first. */
  restoreTimetable: (archiveId: string) => Promise<LifecycleActionResult>;
  renameArchive: (archiveId: string, name: string) => Promise<LifecycleActionResult>;
  /** Permanently removes one archived timetable. Never the active one. */
  deleteArchive: (archiveId: string) => Promise<LifecycleActionResult>;
  /** The archived timetables, freshly read. Not held in state — see below. */
  readArchivedTimetables: () => Promise<ArchivedTimetableSummary[]>;
  /**
   * Every timetable name on the device — the active one's and each archive's.
   *
   * Read on demand rather than held, for the same reason the archived
   * timetables are. The one caller is the import preview, which needs it to
   * predict what the imported copy will be called; the name that is actually
   * used is chosen inside the import's own transaction, so this is allowed to
   * be a prediction and must not become the decision.
   */
  timetableNames: () => Promise<string[]>;
  /**
   * The active timetable as a snapshot, ready to be written to a file.
   *
   * Built from app state rather than re-read from the database, because app
   * state *is* what has been persisted — every successful action is written
   * back before it is shown — and re-reading would introduce a second answer to
   * a question that already has one. It is a pure read of what is on screen, so
   * it takes no transaction, changes nothing, and cannot interleave with a save.
   */
  activeTimetableSnapshot: () => SnapshotResult;
  /** One archived timetable's snapshot, validated, for the same purpose. */
  readArchivedSnapshot: (archiveId: string) => Promise<SnapshotResult>;
  /**
   * Adds a validated snapshot to this device as a *new local copy*, with fresh
   * ids throughout.
   *
   * It becomes the active timetable when there is none, and an archived one
   * otherwise — an import never displaces the timetable the user is using. The
   * snapshot must already have been validated by `storage/timetableFile`; this
   * writes, and does not judge.
   */
  importTimetable: (snapshot: TimetableSnapshot) => Promise<ImportActionResult>;
  /**
   * How many archived timetables there are, as of hydration.
   *
   * The count rather than the list, because the only thing outside the
   * Timetables screen that needs to know is the empty state — which has to
   * decide whether to offer "restore a timetable" at all.
   */
  archivedCount: number;
  /**
   * Creates or updates a class. Stops at an overlap with another class and
   * reports it, unless the user has already confirmed it (`allowOverlap`).
   */
  upsertPlacement: (input: UpsertPlacementInput, options?: OverlapOptions) => ActionResult;
  movePlacement: (input: MovePlacementInput, options?: OverlapOptions) => ActionResult;
  /**
   * Read-only: whether a proposed position is free for a whole series. An
   * overlap comes back with `overlapWith`, which a drag treats as a warning
   * rather than a refusal.
   */
  checkPlacement: (input: MovePlacementInput) => ActionResult;
  /** Read-only: the same question asked of a single date. Changes nothing. */
  checkOccurrence: (input: OccurrencePositionInput) => ActionResult;
  /**
   * The only way a drafted edit to a recurring class reaches the store —
   * and only ever with a scope the user has chosen.
   */
  applyClassEdit: (draft: ClassEditDraft, scope: EditScope, options?: OverlapOptions) => ActionResult;
  deletePlacement: (placementId: string) => void;
  /** Development only; see `createSampleTimetable`. No-op in a release build. */
  loadSampleTimetable: () => void;
  deleteAllData: () => void;
}

/**
 * An empty app: no active timetable, no classes, nothing but defaults.
 *
 * This is both the pre-hydration value and what "delete all data" produces.
 * Note that it has no timetable rather than a default one: a timetable is
 * something the user names, and inventing one to fill a field would put a
 * timetable called nothing in front of somebody who had not made one.
 */
function buildEmptyState(): AppState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    timetable: null,
    timeSlots: [],
    courses: [],
    placements: [],
    exceptions: [],
  };
}

/**
 * What the app holds before storage has answered.
 *
 * Empty, deliberately. This value is never rendered — `BootGate` holds the
 * UI back until hydration finishes — and it is never written, because the
 * persistence effect below does nothing until then. Seeding it instead
 * would mean that any hiccup in hydration showed one particular person's
 * timetable to whoever was holding the phone.
 */
function buildInitialState(): AppState {
  return buildEmptyState();
}

/**
 * The whole stored timetable is handed to the check, exceptions included:
 * an occurrence that has been moved out of a slot no longer defends it, and
 * one that has been moved into a slot does.
 */
function findConflict(state: AppState, candidate: PlacementCandidate): Occurrence | undefined {
  return findPlacementConflict(occurrenceSourceOf(state), candidate);
}

/**
 * The stored timetable as the occurrence rules read it: bounded below by its
 * start date, so a clash is only ever judged on a date the timetable has.
 */
function occurrenceSourceOf(state: AppState) {
  return { ...state, timetableStart: state.timetable?.anchorDate ?? null };
}

/** Whether a date falls before the active timetable starts. */
function isBeforeTimetableStart(state: AppState, date: string): boolean {
  return !isOnOrAfterTimetableStart(date, state.timetable?.anchorDate);
}

/**
 * Refuses to put an occurrence where the timetable does not reach. It would be
 * saved and then never drawn, which reads as the save not having happened.
 */
function beforeStartError(): ActionResult {
  return { ok: false, error: domainError("errors.beforeTimetableStart") };
}

function conflictError(conflict: Occurrence): ActionResult {
  return overlapRefusal(conflict);
}

/** A storage lifecycle failure, in words the UI can show. */
function lifecycleError(failure: LifecycleFailure): { ok: false; error: DomainError } {
  switch (failure.kind) {
    case "nameRequired":
      return { ok: false, error: domainError("errors.timetableNameRequired") };
    case "noActiveTimetable":
      return { ok: false, error: domainError("errors.noActiveTimetable") };
    case "archiveNotFound":
      return { ok: false, error: domainError("errors.archiveGone") };
    case "archiveUnreadable":
      // The detail names a field in a JSON document. It goes to the log, where
      // it is the only thing that would ever explain this, and never to the
      // user, who is told that the archive is damaged.
      console.warn("[temelo/storage] an archived timetable could not be read:", failure.detail);
      return { ok: false, error: domainError("errors.archiveUnreadable") };
  }
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(buildInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageInUse, setStorageInUse] = useState(false);
  const [persistence, setPersistence] = useState<PersistenceStatus>(INITIAL_PERSISTENCE);
  /**
   * How many archived timetables exist.
   *
   * A count, not the list. The archived timetables are read on demand by the
   * one screen that shows them — putting them in app state would mean the
   * whole diff-and-save machinery had to reason about a collection that is
   * never edited through it, and every archive row carries a whole serialized
   * timetable that nothing else ever needs in memory. The count is the only
   * thing the rest of the app asks, and only to decide whether the empty state
   * should offer to restore something.
   */
  const [archivedCount, setArchivedCount] = useState(0);

  const databaseRef = useRef<SQLiteDatabase | null>(null);
  /** What `openTemeloDatabase` reported, kept for the diagnostics panel. */
  const bootstrapRef = useRef<{ schemaVersion: number; repairedColumns: string[] } | null>(null);
  /**
   * The last state handed to the write queue — the baseline every diff is
   * taken against. Null means "the database's contents are unknown", which
   * makes the next save write everything.
   */
  const persistedRef = useRef<PersistedTimetable | null>(null);
  /**
   * The last state that is *known* to be on the disk.
   *
   * The same object as `persistedRef` while writes are succeeding, and the
   * difference between them is the whole recovery story: `persistedRef` is
   * cleared by a failure, because the database's contents stop being known the
   * moment a transaction is rolled back, while this keeps naming the last
   * state that definitely reached it. That is what a failed save is put back
   * to, so the app never keeps showing an academic day the database does not
   * have.
   */
  const lastKnownGoodRef = useRef<AppState | null>(null);
  /**
   * The state as of the most recent render, readable from inside the write
   * queue. A failed write may only revert what is still on screen; if the user
   * has done something since, that newer state is theirs to keep and the
   * database is reconciled to it instead.
   */
  const latestStateRef = useRef<AppState>(state);
  /** Serializes writes, so two quick gestures cannot interleave. */
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  /**
   * Hydration. Runs once: `bootstrapStorage` memoizes the whole open →
   * migrate → import → load sequence, so a development double-mount joins
   * the run already in progress rather than starting a second one.
   */
  useEffect(() => {
    let cancelled = false;
    let stopListening: (() => void) | undefined;

    /*
     * A newer browser tab of the app wants the database (web only; see
     * `util/storageClaim.web.ts`). Take no more changes — with the database
     * ref cleared the persistence effect has nowhere to write — let the
     * writes already queued finish, close it, and show this tab's notice in
     * place of the app. Once this has settled the page reloads, which is what
     * lets go of the database's files and the claim. Registered
     * only once startup has settled, so a tab still opening the database is
     * never asked to give it up halfway.
     */
    const handOver = async () => {
      const db = databaseRef.current;
      databaseRef.current = null;
      setStorageInUse(true);
      await writeQueueRef.current.catch(() => {});
      await db?.closeAsync();
    };

    bootstrapStorage()
      .then(({ db, timetable, archivedCount: archived, schemaVersion, repairedColumns }) => {
        if (cancelled) return;
        stopListening = onStorageRequested(handOver);
        databaseRef.current = db;
        bootstrapRef.current = { schemaVersion, repairedColumns };
        setArchivedCount(archived);

        if (timetable) {
          // The very same object becomes both the state and the diff
          // baseline, so the first persistence pass after hydration sees
          // nothing changed and writes nothing back.
          persistedRef.current = timetable;
          lastKnownGoodRef.current = timetable;
          setState(timetable);
        }
        setHydrated(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Another tab has the database. Not a reason to run in memory — that
        // tab holds the real timetable, and edits here would be lost.
        if (error instanceof StorageInUseError) {
          setStorageInUse(true);
          return;
        }
        // Storage is unavailable — most likely a development build that
        // predates expo-sqlite. Carry on in memory rather than presenting a
        // dead app, but never pretend the data is being saved.
        const message = error instanceof Error ? error.message : String(error);
        console.warn("[temelo/storage] could not open the database; running in memory only", error);
        setStorageError(message);
        setHydrated(true);
        // The claim is still this tab's to give, with nothing to close.
        stopListening = onStorageRequested(handOver);
      });

    return () => {
      cancelled = true;
      stopListening?.();
    };
  }, []);

  /**
   * What the user is currently looking at, kept where the write queue can read
   * it. Its own effect rather than an assignment during render, so it is
   * updated for every state — including the one a revert puts back, which the
   * persistence effect below deliberately returns from early.
   */
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  /**
   * Persistence. Every successful action produces a new state object, and
   * every new state object is diffed against the last one written and saved
   * in a single transaction. Actions that fail their validation return
   * without calling `setState`, so the state is unchanged and there is
   * nothing here to write — which is exactly the "only successful mutations
   * are persisted" rule, enforced by construction rather than by
   * remembering to add a save call to each new action.
   */
  useEffect(() => {
    const db = databaseRef.current;
    if (!hydrated || !db) return;
    if (persistedRef.current === state) return;

    writeQueueRef.current = writeQueueRef.current.then(async () => {
      // Re-read the baseline inside the queue: an earlier write in this chain
      // may have advanced it, or failed and cleared it, since this effect ran.
      const previous = persistedRef.current;
      if (previous === state) return;

      try {
        await saveTimetable(db, state, previous);
        /*
         * Both baselines advance only here, after the transaction has actually
         * committed. The diff baseline used to advance optimistically before
         * the write, which meant a state that never reached the disk was
         * nonetheless treated as the thing on disk — so a later diff was taken
         * against a fiction.
         */
        persistedRef.current = state;
        lastKnownGoodRef.current = state;
        setPersistence((current) => ({
          lastWriteOk: true,
          lastWriteAt: Date.now(),
          lastError: null,
          failureCount: current.failureCount,
          writeCount: current.writeCount + 1,
        }));
      } catch (error: unknown) {
        // The baseline is no longer trustworthy, so the next save is a full
        // write rather than a diff against a state that never landed. That is
        // also what makes this self-healing: once the underlying fault is
        // gone, the next successful write carries everything the failed ones
        // did not.
        persistedRef.current = null;
        const message = error instanceof Error ? error.message : String(error);

        /*
         * The transaction rolled back, so the database still holds the last
         * state that committed — and the app has to go back to agreeing with
         * it. Leaving the rejected state on screen is what made a failed
         * academic-day save so damaging: the grid drew seven periods, SQLite
         * held eight, every later diff was taken against the wrong side of
         * that, and a restart silently threw the session away.
         *
         * Two conditions, both load-bearing:
         *
         *  - only when there *is* a known-good state. Before the first
         *    successful write there is nothing to go back to, and inventing
         *    one would discard the user's only copy of their work.
         *  - only when the rejected state is still the one on screen. If the
         *    user has changed something since, that is a decision made after
         *    the failure and is not ours to undo; the cleared baseline above
         *    makes the next attempt a full write, which converges the database
         *    on it instead.
         *
         * Reverting cannot loop. `persistedRef` is set to the very object the
         * state is being put back to, so the effect that this `setState`
         * schedules finds `persistedRef.current === state` and writes nothing.
         */
        const knownGood = lastKnownGoodRef.current;
        if (knownGood && knownGood !== state && latestStateRef.current === state) {
          persistedRef.current = knownGood;
          setState(knownGood);
        }

        /*
         * `console.error`, not `warn`. A failed write means the app is running
         * in memory only and everything the user does will be gone when the
         * process dies — which is the single most damaging thing that can go
         * wrong here, and it used to be one grey line in a log nobody reads.
         */
        console.error("[temelo/storage] a change was NOT saved; the app is running in memory only:", message, error);

        setPersistence((current) => ({
          lastWriteOk: false,
          lastWriteAt: Date.now(),
          lastError: message,
          failureCount: current.failureCount + 1,
          writeCount: current.writeCount + 1,
        }));
      }
    });
  }, [state, hydrated]);

  const value = useMemo<AppStateContextValue>(() => {
    /*
     * Reads the database's real shape, on demand, for the development
     * diagnostics panel. Deliberately a function rather than state: it hits
     * the disk, and nothing outside that panel should be paying for it.
     */
    const readStorageReport: AppStateContextValue["readStorageReport"] = async () => {
      const db = databaseRef.current;
      if (!db) return null;
      return readStorageReport_(db, bootstrapRef.current?.repairedColumns ?? []);
    };

    const setVisibleWeekdays: AppStateContextValue["setVisibleWeekdays"] = (input) => {
      const visibleWeekdays = normalizeVisibleWeekdays(input.visibleWeekdays);
      if (!visibleWeekdays) return { ok: false, error: domainError("errors.noVisibleDays") };
      setState((prev) =>
        sameWeekdays(prev.settings.visibleWeekdays, visibleWeekdays)
          ? prev
          : { ...prev, settings: { ...prev.settings, visibleWeekdays } },
      );
      return { ok: true };
    };

    const setGridOrientation: AppStateContextValue["setGridOrientation"] = (input) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, gridOrientation: input.gridOrientation },
      }));
    };

    const setAppearancePreference: AppStateContextValue["setAppearancePreference"] = (input) => {
      setState((prev) =>
        prev.settings.appearancePreference === input.appearancePreference
          ? prev
          : { ...prev, settings: { ...prev.settings, appearancePreference: input.appearancePreference } },
      );
    };

    const setLanguagePreference: AppStateContextValue["setLanguagePreference"] = (input) => {
      setState((prev) =>
        prev.settings.languagePreference === input.languagePreference
          ? prev
          : { ...prev, settings: { ...prev.settings, languagePreference: input.languagePreference } },
      );
    };

    const setDefaultReminder: AppStateContextValue["setDefaultReminder"] = (input) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, defaultReminderMinutes: input.reminderMinutes },
      }));
    };

    const setAcademicDayConfig: AppStateContextValue["setAcademicDayConfig"] = (input) => {
      if (!state.timetable) return { ok: false, error: domainError("errors.noActiveTimetable") };
      const result = generateTimeSlots({
        dayStart: input.academicDayStart,
        lessonDurationMinutes: input.defaultLessonDurationMinutes,
        breakDurationMinutes: input.defaultBreakDurationMinutes,
        slotCount: input.slotCount,
      });
      if (!result.ok) return { ok: false, error: result.error };

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          academicDayStart: input.academicDayStart,
          defaultLessonDurationMinutes: input.defaultLessonDurationMinutes,
          defaultBreakDurationMinutes: input.defaultBreakDurationMinutes,
          slotCount: input.slotCount,
        },
        timeSlots: result.slots.map((slot) => ({
          id: createId(),
          position: slot.position,
          startTime: slot.startTime,
          endTime: slot.endTime,
        })),
        placements: prev.placements.map((placement) =>
          placement.deletedAt ? placement : { ...placement, deletedAt: now, updatedAt: now },
        ),
        // Exceptions point at periods too, so they cannot outlive the
        // periods the old academic day was made of.
        exceptions: prev.exceptions.map((exception) =>
          exception.deletedAt ? exception : { ...exception, deletedAt: now, updatedAt: now },
        ),
      }));
      return { ok: true };
    };

    const renameActiveTimetable: AppStateContextValue["renameActiveTimetable"] = (input) => {
      if (!state.timetable) return { ok: false, error: domainError("errors.noActiveTimetable") };
      const name = normalizeTimetableName(input.name);
      if (!name) return { ok: false, error: domainError("errors.timetableNameRequired") };
      if (name === state.timetable.name) return { ok: true };

      const now = new Date().toISOString();
      setState((prev) =>
        prev.timetable ? { ...prev, timetable: { ...prev.timetable, name, updatedAt: now } } : prev,
      );
      return { ok: true };
    };

    const setTimetableStartDate: AppStateContextValue["setTimetableStartDate"] = (input) => {
      if (!state.timetable) return { ok: false, error: domainError("errors.noActiveTimetable") };
      if (!isValidIsoDate(input.startDate)) return { ok: false, error: domainError("errors.dateInvalid") };
      if (input.startDate === state.timetable.anchorDate) return { ok: true };

      const now = new Date().toISOString();
      setState((prev) =>
        prev.timetable
          ? { ...prev, timetable: { ...prev.timetable, anchorDate: input.startDate, updatedAt: now } }
          : prev,
      );
      return { ok: true };
    };

    /*
     * The four operations that replace one whole timetable with another.
     *
     * All of them go around the persistence effect rather than through it, and
     * that is deliberate: what they do is not expressible as a diff against
     * what the app is currently showing. So each one writes in its own storage
     * transaction and hands back the state that is now on disk, which becomes
     * both the new app state *and* the new diff baseline — the same pair
     * hydration establishes. Without setting the baseline too, the next
     * ordinary edit would be diffed against a timetable that no longer exists
     * and would try to write its records back.
     *
     * `settleLifecycle` is that bookkeeping, in one place, so no operation can
     * do four fifths of it.
     */
    const settleLifecycle = (next: PersistedTimetable): void => {
      persistedRef.current = next;
      lastKnownGoodRef.current = next;
      latestStateRef.current = next;
      setState(next);
      setPersistence((current) => ({
        lastWriteOk: true,
        lastWriteAt: Date.now(),
        lastError: null,
        failureCount: current.failureCount,
        writeCount: current.writeCount + 1,
      }));
    };

    /**
     * A lifecycle operation, run behind the same write queue as everything
     * else.
     *
     * Queued rather than fired straight at the database, because an ordinary
     * save may still be in flight — an academic-day change, say — and a swap
     * that interleaved with it would archive half of one timetable. The queue
     * is what makes "one transaction" mean something at the app's level and
     * not only at SQLite's.
     */
    const runLifecycle = <T extends object = object>(
      operation: (db: SQLiteDatabase, current: PersistedTimetable) => Promise<LifecycleOutcome<T>>,
    ): Promise<LifecycleOutcome<T>> => {
      const db = databaseRef.current;
      if (!db) return Promise.resolve({ ok: false, error: domainError("errors.storageWriteFailed") });

      const run = writeQueueRef.current.then(async () => {
        try {
          // The state as the queue reaches it, not as it was when the button
          // was pressed: anything queued ahead of this may have changed it.
          return await operation(db, latestStateRef.current);
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          console.error("[temelo/storage] a timetable lifecycle change was NOT saved:", message, error);
          setPersistence((current) => ({
            lastWriteOk: false,
            lastWriteAt: Date.now(),
            lastError: message,
            failureCount: current.failureCount + 1,
            writeCount: current.writeCount + 1,
          }));
          // The transaction rolled back, so the database still holds what it
          // held. The app is already showing that, and nothing here changed
          // it — but the baseline is cleared so the next ordinary save is a
          // full write rather than a diff against an assumption.
          persistedRef.current = null;
          return { ok: false, error: domainError("errors.storageWriteFailed") };
        }
      });

      // The queue's tail must not inherit this rejection; it cannot reject
      // anyway, but the rule is the same one `storage/transaction` follows.
      writeQueueRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    };

    const refreshArchivedCount = async (db: SQLiteDatabase): Promise<void> => {
      setArchivedCount(await countArchivedTimetables(db));
    };

    const createNewTimetable: AppStateContextValue["createNewTimetable"] = (input) => {
      // A blank name is not refused: storage picks "Timetable1" or the lowest
      // free number, inside the same transaction that creates it.
      const name = normalizeTimetableName(input.name) ?? "";

      const slots = generateTimeSlots({
        dayStart: input.academicDay.academicDayStart,
        lessonDurationMinutes: input.academicDay.defaultLessonDurationMinutes,
        breakDurationMinutes: input.academicDay.defaultBreakDurationMinutes,
        slotCount: input.academicDay.slotCount,
      });
      if (!slots.ok) return Promise.resolve({ ok: false, error: slots.error });

      const payload: NewTimetableInput = {
        name,
        defaultName: input.defaultName,
        settings: {
          visibleWeekdays: normalizeVisibleWeekdays(input.visibleWeekdays) ?? DEFAULT_SETTINGS.visibleWeekdays,
          academicDayStart: input.academicDay.academicDayStart,
          defaultLessonDurationMinutes: input.academicDay.defaultLessonDurationMinutes,
          defaultBreakDurationMinutes: input.academicDay.defaultBreakDurationMinutes,
          slotCount: input.academicDay.slotCount,
        },
        timeSlots: slots.slots.map((slot) => ({
          id: createId(),
          position: slot.position,
          startTime: slot.startTime,
          endTime: slot.endTime,
        })),
        anchorDate: timetableStartDateFrom(input.startDate),
        now: new Date().toISOString(),
      };

      return runLifecycle(async (db, current) => {
        const result = await createTimetable(db, current, payload);
        if (!result.ok) return lifecycleError(result.reason);
        settleLifecycle(result.state);
        await refreshArchivedCount(db);
        return { ok: true };
      });
    };

    const archiveCurrentTimetable: AppStateContextValue["archiveCurrentTimetable"] = () =>
      runLifecycle(async (db, current) => {
        const result = await archiveActiveTimetable(db, current, new Date().toISOString());
        if (!result.ok) return lifecycleError(result.reason);
        settleLifecycle(result.state);
        await refreshArchivedCount(db);
        return { ok: true };
      });

    const restoreTimetable: AppStateContextValue["restoreTimetable"] = (archiveId) =>
      runLifecycle(async (db, current) => {
        const result = await restoreArchivedTimetable(db, current, archiveId, new Date().toISOString());
        if (!result.ok) return lifecycleError(result.reason);
        settleLifecycle(result.state);
        await refreshArchivedCount(db);
        return { ok: true };
      });

    const renameArchive: AppStateContextValue["renameArchive"] = (archiveId, name) =>
      runLifecycle(async (db) => {
        const result = await renameArchivedTimetable(db, archiveId, name);
        return result.ok ? { ok: true } : lifecycleError(result.reason);
      });

    const deleteArchive: AppStateContextValue["deleteArchive"] = (archiveId) =>
      runLifecycle(async (db) => {
        const result = await deleteArchivedTimetable(db, archiveId);
        if (!result.ok) return lifecycleError(result.reason);
        await refreshArchivedCount(db);
        return { ok: true };
      });

    const readArchivedTimetables: AppStateContextValue["readArchivedTimetables"] = async () => {
      const db = databaseRef.current;
      if (!db) return [];
      return listArchivedTimetables(db);
    };

    const timetableNames: AppStateContextValue["timetableNames"] = async () => {
      const db = databaseRef.current;
      // The one name that is knowable without the database is still worth
      // giving: without it a preview drawn before storage opened would offer a
      // name that collides with the timetable on screen.
      const current = latestStateRef.current;
      if (!db) return current.timetable ? [current.timetable.name] : [];
      return listTimetableNames(db, current);
    };

    const activeTimetableSnapshot: AppStateContextValue["activeTimetableSnapshot"] = () => {
      const timetable = state.timetable;
      if (!timetable) return { ok: false, error: domainError("errors.noActiveTimetable") };
      return {
        ok: true,
        snapshot: buildTimetableSnapshot({
          timetable,
          // The timetable's half of settings and no more: appearance, language
          // and the default reminder are the user's, not the timetable's, and
          // must not travel to somebody else's phone. The line is
          // `TIMETABLE_SETTING_KEYS`, drawn once, in `types/models`.
          settings: timetableSettingsOf(state.settings),
          timeSlots: state.timeSlots,
          courses: state.courses,
          placements: state.placements,
          exceptions: state.exceptions,
        }),
      };
    };

    const readArchivedSnapshot: AppStateContextValue["readArchivedSnapshot"] = async (archiveId) => {
      const db = databaseRef.current;
      if (!db) return { ok: false, error: domainError("errors.archiveGone") };
      const result = await readArchivedSnapshotRow(db, archiveId);
      if (result.ok) return { ok: true, snapshot: result.snapshot };
      const failure = lifecycleError(result.reason);
      return failure.ok ? { ok: false, error: domainError("errors.archiveGone") } : failure;
    };

    const importTimetable: AppStateContextValue["importTimetable"] = (snapshot) =>
      runLifecycle(async (db, current) => {
        const result = await importTimetableSnapshot(db, current, snapshot, new Date().toISOString());
        /*
         * Only the activate path changed app state; the archive path wrote one
         * row and left the working tables alone. `settleLifecycle` is correct
         * for both — it is handed the state read back from inside the
         * transaction either way — and running it unconditionally is what keeps
         * the diff baseline honest rather than depending on which branch ran.
         */
        settleLifecycle(result.state);
        await refreshArchivedCount(db);
        return { ok: true, destination: result.destination, timetableId: result.timetableId };
      });

    const upsertPlacement: AppStateContextValue["upsertPlacement"] = (input, options = {}) => {
      // A class has to belong to a timetable. Nothing can reach here without
      // one today — the grid is not drawn without one — but the store is where
      // that has to be true, not the screen.
      if (!state.timetable) return { ok: false, error: domainError("errors.noActiveTimetable") };
      const name = input.name.trim();
      if (!name) return { ok: false, error: domainError("errors.classNameRequired") };
      if (!isValidIsoDate(input.startsOn)) {
        return { ok: false, error: domainError("errors.startDateInvalid") };
      }
      if (!isValidIsoDate(input.endsOn)) {
        return { ok: false, error: domainError("errors.endDateInvalid") };
      }
      if (!isIsoDateBeforeOrEqual(input.startsOn, input.endsOn)) {
        return { ok: false, error: domainError("errors.endBeforeStart") };
      }
      // A one-off *is* its date. A series may begin earlier than the timetable
      // — it is simply not drawn until the timetable starts — but a one-off
      // placed before it would never be drawn at all.
      if (input.recurrenceType === "once" && isBeforeTimetableStart(state, input.startsOn)) return beforeStartError();

      const slotSpan = Math.max(1, input.slotSpan ?? 1);
      // A one-off is only ever its own date; the flag says nothing about it.
      const startsWithTimetable = input.recurrenceType !== "once" && input.startsWithTimetable;
      const candidate: PlacementCandidate = {
        placementId: input.placementId,
        weekday: input.weekday,
        timeSlotId: input.timeSlotId,
        slotSpan,
        recurrenceType: input.recurrenceType,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        startsWithTimetable,
      };
      const existing = input.placementId
        ? state.placements.find((placement) => placement.id === input.placementId)
        : undefined;
      if (input.placementId && !existing) return { ok: false, error: domainError("errors.classGone") };

      // An update that leaves the class exactly where it was cannot overlap
      // anything it did not already overlap — and that one was accepted.
      const mayOverlap = !options.allowOverlap && !(existing && sameOccupancy(existing, candidate));
      if (mayOverlap) {
        const conflict = findConflict(state, candidate);
        if (conflict) return conflictError(conflict);
      }

      const now = new Date().toISOString();

      if (existing) {

        setState((prev) => ({
          ...prev,
          courses: prev.courses.map((course) =>
            course.id === existing.courseId
              ? {
                  ...course,
                  name,
                  room: input.room.trim(),
                  teacher: input.teacher.trim(),
                  notes: input.notes.trim(),
                  appearanceId: input.appearanceId ?? course.appearanceId,
                  updatedAt: now,
                }
              : course,
          ),
          placements: prev.placements.map((placement) =>
            placement.id === input.placementId
              ? {
                  ...placement,
                  timeSlotId: input.timeSlotId,
                  slotSpan,
                  recurrenceType: input.recurrenceType,
                  startsOn: input.startsOn,
                  endsOn: input.endsOn,
                  startsWithTimetable,
                  reminderMinutes: input.reminderMinutes,
                  updatedAt: now,
                }
              : placement,
          ),
        }));
        return { ok: true };
      }

      const courseId = createId();
      const newCourse: Course = {
        id: courseId,
        name,
        room: input.room.trim(),
        teacher: input.teacher.trim(),
        notes: input.notes.trim(),
        // The editor always supplies one; the fallback keeps the rotation
        // correct for any caller that does not care about colour.
        appearanceId: input.appearanceId ?? nextClassColorId(state.courses),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      const newPlacement: Placement = {
        id: createId(),
        courseId,
        weekday: input.weekday,
        timeSlotId: input.timeSlotId,
        slotSpan,
        recurrenceType: input.recurrenceType,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        startsWithTimetable,
        reminderMinutes: input.reminderMinutes,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      setState((prev) => ({
        ...prev,
        courses: [...prev.courses, newCourse],
        placements: [...prev.placements, newPlacement],
      }));
      return { ok: true };
    };

    /**
     * The series a move would produce: the same placement, at the proposed
     * position, with its date range carried along by the move.
     *
     * The range has to travel with it. Parity of an every-two-week class is
     * counted from its own first occurrence, which is derived from its start
     * date *and* its weekday — so a candidate that took the new weekday but
     * kept the stored start date would be judged on a fortnight half the
     * series was never on. `applyClassEditScope` shifts the range for the
     * same reason, through the same helper, so the check and the commit
     * cannot disagree.
     */
    const movedCandidate = (existing: Placement, input: MovePlacementInput): PlacementCandidate => ({
      placementId: existing.id,
      weekday: input.weekday,
      timeSlotId: input.timeSlotId,
      slotSpan: Math.max(1, input.slotSpan),
      recurrenceType: existing.recurrenceType,
      startsWithTimetable: existing.startsWithTimetable,
      ...seriesRangeMovedTo(existing, input.occurrenceDate, input.date),
    });

    /**
     * The same validation `movePlacement` applies, without applying it —
     * so a drag in progress can show whether where it is hovering would be
     * accepted, using one rule rather than two.
     */
    const checkPlacement: AppStateContextValue["checkPlacement"] = (input) => {
      const existing = state.placements.find((placement) => placement.id === input.placementId);
      if (!existing || existing.deletedAt) return { ok: false, error: domainError("errors.classGone") };
      if (isBeforeTimetableStart(state, input.date)) return beforeStartError();

      const conflict = findConflict(state, movedCandidate(existing, input));
      return conflict ? conflictError(conflict) : { ok: true };
    };

    /**
     * Whether one occurrence — or a range that is not a class yet — can sit
     * at a position on a single date. The whole-series check would be the
     * wrong question for both: an occurrence that has already stepped out of
     * its series answers only for its own date.
     */
    const checkOccurrence: AppStateContextValue["checkOccurrence"] = (input) => {
      if (isBeforeTimetableStart(state, input.date)) return beforeStartError();
      const conflict = findOccurrenceConflict(occurrenceSourceOf(state), {
        occurrenceId: input.occurrenceId,
        date: input.date,
        timeSlotId: input.timeSlotId,
        slotSpan: Math.max(1, input.slotSpan),
      });
      return conflict ? conflictError(conflict) : { ok: true };
    };

    /**
     * The settled result of a grid drag or resize. Only the position moves,
     * so the course and the recurrence rule are left untouched; the date
     * range travels with the move rather than staying behind.
     */
    const movePlacement: AppStateContextValue["movePlacement"] = (input, options = {}) => {
      const existing = state.placements.find((placement) => placement.id === input.placementId);
      if (!existing || existing.deletedAt) return { ok: false, error: domainError("errors.classGone") };
      if (isBeforeTimetableStart(state, input.date)) return beforeStartError();

      const candidate = movedCandidate(existing, input);
      const dates = { startsOn: candidate.startsOn, endsOn: candidate.endsOn };
      const unchanged =
        existing.weekday === input.weekday &&
        existing.timeSlotId === input.timeSlotId &&
        existing.slotSpan === candidate.slotSpan &&
        existing.startsOn === dates.startsOn;
      if (unchanged) return { ok: true };

      if (!options.allowOverlap) {
        const conflict = findConflict(state, candidate);
        if (conflict) return conflictError(conflict);
      }

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        placements: prev.placements.map((placement) =>
          placement.id === input.placementId
            ? {
                ...placement,
                weekday: input.weekday,
                timeSlotId: input.timeSlotId,
                slotSpan: candidate.slotSpan,
                ...dates,
                updatedAt: now,
              }
            : placement,
        ),
      }));
      return { ok: true };
    };

    /**
     * A drafted edit, applied at the scope the user picked. All of the
     * recurrence reasoning lives in the domain; this only decides when its
     * result becomes state.
     */
    const applyClassEdit: AppStateContextValue["applyClassEdit"] = (draft, scope, options = {}) => {
      if (isBeforeTimetableStart(state, draft.effectiveDate)) return beforeStartError();
      const result = applyClassEditScope(
        {
          timeSlots: state.timeSlots,
          courses: state.courses,
          placements: state.placements,
          exceptions: state.exceptions,
          timetableStart: state.timetable?.anchorDate ?? null,
        },
        draft,
        scope,
        new Date().toISOString(),
        options,
      );
      if (!result.ok) return result.overlapWith ? { ok: false, error: result.error, overlapWith: result.overlapWith } : { ok: false, error: result.error };

      setState((prev) => ({
        ...prev,
        courses: result.next.courses,
        placements: result.next.placements,
        exceptions: result.next.exceptions,
      }));
      return { ok: true };
    };

    const deletePlacement: AppStateContextValue["deletePlacement"] = (placementId) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        placements: prev.placements.map((placement) =>
          placement.id === placementId ? { ...placement, deletedAt: now, updatedAt: now } : placement,
        ),
        // Nothing may keep referring to a series that is gone.
        exceptions: prev.exceptions.map((exception) =>
          exception.placementId === placementId && !exception.deletedAt
            ? { ...exception, deletedAt: now, updatedAt: now }
            : exception,
        ),
      }));
    };

    /*
     * A developer convenience, and gated here as well as in the UI that
     * offers it. Sample classes must never be able to appear in a real
     * user's timetable, and one guard that lives next to the call is worth
     * more than an assumption about which screens ship.
     */
    const loadSampleTimetable: AppStateContextValue["loadSampleTimetable"] = () => {
      if (!__DEV__) return;
      setState(createSampleTimetable());
    };

    /*
     * "Delete all data".
     *
     * A lifecycle operation, not an empty state handed to the ordinary save
     * path. That path would empty the working tables and then leave both the
     * `active_timetable` row — it never deletes one, by design — and every
     * archived timetable exactly where they were, which is a database claiming
     * a timetable with no periods in it and a list of archives the user just
     * asked to be rid of.
     *
     * With no database at all the app is running in memory, and clearing the
     * state is the whole of what "delete everything" can mean.
     */
    const deleteAllData: AppStateContextValue["deleteAllData"] = () => {
      if (!databaseRef.current) {
        setState(buildEmptyState());
        return;
      }
      void runLifecycle(async (db) => {
        const state = await deleteAllTimetableData(db, { ...DEFAULT_SETTINGS });
        settleLifecycle(state);
        setArchivedCount(0);
        return { ok: true };
      });
    };

    return {
      state,
      hydrated,
      storageError,
      storageInUse,
      persistence,
      archivedCount,
      readStorageReport,
      setVisibleWeekdays,
      setGridOrientation,
      setAppearancePreference,
      setLanguagePreference,
      setDefaultReminder,
      setAcademicDayConfig,
      renameActiveTimetable,
      setTimetableStartDate,
      createNewTimetable,
      archiveCurrentTimetable,
      restoreTimetable,
      renameArchive,
      deleteArchive,
      readArchivedTimetables,
      timetableNames,
      activeTimetableSnapshot,
      readArchivedSnapshot,
      importTimetable,
      upsertPlacement,
      movePlacement,
      checkPlacement,
      checkOccurrence,
      applyClassEdit,
      deletePlacement,
      loadSampleTimetable,
      deleteAllData,
    };
  }, [state, hydrated, storageError, storageInUse, persistence, archivedCount]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error("useAppState must be used within an AppStateProvider.");
  }
  return context;
}

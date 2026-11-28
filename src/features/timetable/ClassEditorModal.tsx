import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DateField } from "@/components/DateField";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { ReminderField } from "@/components/ReminderField";
import { READABLE_COLUMN_WIDTH } from "@/components/ScreenContainer";
import { SwitchRow } from "@/components/SwitchRow";
import { TextField } from "@/components/TextField";
import { nextClassColorId, type ClassColorId } from "@/domain/classColor";
import {
  classEditorSchedule,
  createPendingClassEdit,
  draftHasChanges,
  editorSeriesStart,
  validateClassEditDraft,
  type PendingClassEdit,
  type SeriesStartChoice,
} from "@/domain/classEdit";
import type { DomainError } from "@/domain/errors";
import { firstSeriesDate } from "@/domain/recurrence";
import type { ReminderMinutes } from "@/domain/reminder";
import type { Weekday } from "@/domain/week";
import type { ScheduledClass } from "@/domain/timetable";
import { ChoiceRowField } from "@/components/ChoiceRowField";
import { FormSection } from "@/components/FormSection";
import { ClassColorField } from "@/features/timetable/ClassColorField";
import { useReminderStatus } from "@/features/reminders/useReminderStatus";
import { useI18n } from "@/i18n/I18nProvider";
import { useAppState, type UpsertPlacementInput } from "@/state/AppStateContext";
import { useIsDesktop } from "@/theme/useIsDesktop";
import { useTheme } from "@/theme/useTheme";
import type { RecurrenceType, TimeSlot, Timetable } from "@/types/models";
import { DESKTOP_CARD_SHADOW } from "@/theme/shadow";

interface ClassEditorModalProps {
  visible: boolean;
  onClose: () => void;
  weekday: Weekday;
  /** Date of the tapped cell, in the week that was on screen. */
  date: string;
  timeSlot: TimeSlot;
  /** Periods the class occupies — set by resizing it in the grid. */
  slotSpan: number;
  /** End of the last period in the span. */
  endTime: string;
  timetable: Timetable;
  existing?: ScheduledClass;
  /**
   * Edits to a repeating class leave here as a draft rather than as a
   * change: the screen asks which occurrences they apply to first.
   */
  onRequestScope: (edit: PendingClassEdit) => void;
  /**
   * "Add another class at this time": reopen the editor on the same cell for a
   * new class. Offered only while editing an existing one — it is the way to
   * put a second class into a slot that already has one.
   */
  onAddAnother?: () => void;
}

/**
 * Which picker is open — at most one at a time. The colour unfolds in place;
 * a one-off's date and a series' start date each open a sheet over the form.
 */
type OpenPicker = "date" | "startDate" | "color" | null;

/** The two answers to "Starts", as the choice row names them. */
type StartMode = "timetable" | "date";

/** Answers Android's Back before the editor does; true when it handled it. */
type BackInterceptor = (() => boolean) | null;

export function ClassEditorModal({
  visible,
  onClose,
  weekday,
  date,
  timeSlot,
  slotSpan,
  endTime,
  timetable,
  existing,
  onRequestScope,
  onAddAnother,
}: ClassEditorModalProps) {
  /*
   * Back inside a native Modal arrives as `onRequestClose` and never as a
   * BackHandler event, so an open date sheet cannot hear it for itself. The
   * form registers what Back should close first, and only when nothing is
   * registered does Back close the editor.
   */
  const backInterceptor = useRef<BackInterceptor>(null);
  const setBackInterceptor = useCallback((handler: BackInterceptor) => {
    backInterceptor.current = handler;
  }, []);

  /*
   * On a phone the editor is a whole screen sliding up. On a desktop it is a
   * dialog over the week — the week stays in view behind it, the way a desktop
   * calendar's event editor sits over the calendar. Clicking outside it is the
   * same request as Back or Escape, and goes through the same interceptor.
   */
  const isDesktop = useIsDesktop();
  function requestClose() {
    if (backInterceptor.current?.()) return;
    onClose();
  }

  const form = visible ? (
        <ClassEditorForm
          key={`${weekday}-${date}-${timeSlot.id}-${existing?.occurrenceId ?? "new"}`}
          onBackInterceptorChange={setBackInterceptor}
          onClose={onClose}
          weekday={weekday}
          date={date}
          timeSlot={timeSlot}
          slotSpan={slotSpan}
          endTime={endTime}
          timetable={timetable}
          existing={existing}
          onRequestScope={onRequestScope}
          onAddAnother={onAddAnother}
        />
      ) : null;

  return (
    <Modal
      visible={visible}
      transparent={isDesktop}
      animationType={isDesktop ? "fade" : "slide"}
      onRequestClose={requestClose}
      presentationStyle={Platform.OS === "ios" ? "fullScreen" : undefined}
    >
      {isDesktop && form ? <DesktopEditorFrame onDismiss={requestClose}>{form}</DesktopEditorFrame> : form}
    </Modal>
  );
}

/** The desktop dialog the editor sits in: a backdrop, and a card in the middle. */
function DesktopEditorFrame({ onDismiss, children }: { onDismiss: () => void; children: ReactNode }) {
  const { colors, radii, borderWidth } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.desktopRoot}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={t("common.close")}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.desktopCard,
          {
            borderRadius: radii.lg * 1.4,
            borderWidth: borderWidth.thin,
            borderColor: colors.divider,
            backgroundColor: colors.background,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function ClassEditorForm({
  onBackInterceptorChange,
  onClose,
  weekday,
  date,
  timeSlot,
  slotSpan,
  endTime,
  timetable,
  existing,
  onRequestScope,
  onAddAnother,
}: Omit<ClassEditorModalProps, "visible"> & { onBackInterceptorChange: (handler: BackInterceptor) => void }) {
  const { colors, spacing, typography, borderWidth } = useTheme();
  const { t, format } = useI18n();
  const { state, upsertPlacement, deletePlacement, setDefaultReminder } = useAppState();
  const reminderStatus = useReminderStatus();

  const defaultReminderMinutes = state.settings.defaultReminderMinutes;

  const [name, setName] = useState(existing?.course.name ?? "");
  const [room, setRoom] = useState(existing?.course.room ?? "");
  const [teacher, setTeacher] = useState(existing?.course.teacher ?? "");
  const [notes, setNotes] = useState(existing?.course.notes ?? "");
  /*
   * The colour this occurrence currently reads as — which a previous "only
   * this occurrence" edit may have set apart from its series — and, for a
   * brand-new class, the next colour in the rotation.
   *
   * Seeded once, when the form mounts, so the suggested colour cannot change
   * underneath the user while they are typing a name.
   */
  const [appearanceId, setAppearanceId] = useState<ClassColorId>(
    () => (existing?.course.appearanceId as ClassColorId | undefined) ?? nextClassColorId(state.courses),
  );
  // Recurrence is a property of the series, never of the occurrence that was
  // tapped — so these read from the series even when this occurrence has
  // been moved or altered on its own.
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(existing?.basePlacement.recurrenceType ?? "weekly");
  // A one-off defaults to the day that was tapped.
  const [onceDate, setOnceDate] = useState(
    existing?.basePlacement.recurrenceType === "once" ? existing.basePlacement.startsOn : date,
  );
  /**
   * A new class starts at the current global default; an existing one shows
   * the reminder *this occurrence* has, which a one-off edit may have set
   * apart from the rest of its series.
   */
  /*
   * Where a repeating class begins. Seeded from the stored series — with the
   * timetable, or the first lesson of a series that has its own start — and
   * sent with the save only once the user has touched it, so opening the
   * editor on a class can never re-anchor it by accident.
   */
  const initialStart = editorSeriesStart(existing?.basePlacement, date, timetable.anchorDate);
  const [startMode, setStartMode] = useState<StartMode>(initialStart.withTimetable ? "timetable" : "date");
  const [startDate, setStartDate] = useState(initialStart.date);
  const [startTouched, setStartTouched] = useState(false);
  const [reminderMinutes, setReminderMinutes] = useState<ReminderMinutes>(
    existing ? existing.placement.reminderMinutes : defaultReminderMinutes,
  );
  const [makeReminderDefault, setMakeReminderDefault] = useState(false);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const [openPicker, setOpenPicker] = useState<OpenPicker>(null);
  const [nameError, setNameError] = useState<DomainError | undefined>();
  const [formError, setFormError] = useState<DomainError | undefined>();
  /**
   * A save that stopped at an overlap, waiting for "Add anyway". It holds the
   * exact input, so confirming saves precisely what was about to be saved.
   */
  const [overlap, setOverlap] = useState<{ name: string; input: UpsertPlacementInput } | null>(null);

  const isOneOff = recurrenceType === "once";

  /*
   * The series' dates. A one-off's date is offered because it is the lesson
   * itself; a repeating class offers only where it starts. Untouched, a
   * stored series keeps its anchor, end and `startsWithTimetable` exactly as
   * they are; a new one anchors on the tapped week. See `classEditorSchedule`.
   */
  const startChoice: SeriesStartChoice | undefined = !startTouched
    ? undefined
    : startMode === "timetable"
      ? { withTimetable: true }
      : { withTimetable: false, date: startDate };
  const schedule = classEditorSchedule({
    recurrenceType,
    tappedDate: date,
    onceDate,
    timetableStart: timetable.anchorDate,
    base: existing?.basePlacement,
    start: startChoice,
  });

  const START_OPTIONS: { label: string; value: StartMode }[] = [
    { label: t("classEditor.startsWithTimetable"), value: "timetable" },
    { label: t("classEditor.startsOnDate"), value: "date" },
  ];

  /*
   * The first lesson the chosen start actually produces — the next matching
   * weekday on or after it, and for an every-two-weeks class the one that
   * fixes which half of the fortnight it is on. Named in the summary so a
   * Wednesday picked for a Monday class reads as the Monday it means.
   */
  const firstLesson =
    !isOneOff && startMode === "date"
      ? firstSeriesDate({
          weekday: existing?.basePlacement.weekday ?? weekday,
          recurrenceType,
          startsOn: startDate,
          endsOn: schedule.endsOn,
          startsWithTimetable: false,
        })
      : null;

  const RECURRENCE_OPTIONS: { label: string; value: RecurrenceType }[] = [
    { label: t("recurrence.weekly"), value: "weekly" },
    { label: t("recurrence.biweekly"), value: "biweekly" },
    { label: t("recurrence.once"), value: "once" },
  ];

  /*
   * Offered only when the choice actually differs from what new classes
   * already get — compared against the current default, whatever it now is,
   * rather than against the value it started life as. Picking the default
   * again is not a decision worth asking a question about.
   */
  const reminderDiffersFromDefault = reminderMinutes !== defaultReminderMinutes;
  const remindersBlocked = reminderStatus.permission === "denied";
  // The web build: no notifications at all, so say where reminders do work —
  // but only once the class actually has one.
  const remindersUnavailable = reminderStatus.permission === "unavailable" && reminderMinutes !== null;
  /*
   * Why the OS has not asked yet, said at the one moment it is worth
   * knowing: the user has just chosen a lead time and nothing visible
   * happened. Only while a reminder is actually set — on a class with no
   * reminder there is nothing to explain.
   */
  const remindersUnasked = reminderStatus.permission === "undetermined" && reminderMinutes !== null;

  /*
   * "One time on 3 Nov" / "Repeats every week" / "Repeats every two weeks".
   *
   * The two recurring forms no longer name an end date because there is not
   * one to name: a repeating class runs until the user changes or deletes it.
   * The sentence used to read "Every week until 22 Dec", where the date was
   * the estimate onboarding had made them type months earlier — and the single
   * most surprising thing in the app was discovering it had been enforced.
   */
  const summaryText = isOneOff
    ? t("classEditor.summaryOnce", { date: format.dateLong(onceDate) })
    : firstLesson
      ? recurrenceType === "biweekly"
        ? t("classEditor.summaryBiweeklyFrom", { date: format.dateLong(firstLesson) })
        : t("classEditor.summaryWeeklyFrom", { date: format.dateLong(firstLesson) })
      : recurrenceType === "biweekly"
        ? t("classEditor.summaryBiweekly")
        : t("classEditor.summaryWeekly");

  const slotText =
    slotSpan > 1
      ? t("classEditor.slotSpan", {
          weekday: format.weekdayLong(weekday),
          from: timeSlot.position,
          to: timeSlot.position + slotSpan - 1,
          start: timeSlot.startTime,
          end: endTime,
        })
      : t("classEditor.slot", {
          weekday: format.weekdayLong(weekday),
          period: timeSlot.position,
          start: timeSlot.startTime,
          end: endTime,
        });

  function togglePicker(picker: Exclude<OpenPicker, null>) {
    setOpenPicker((current) => (current === picker ? null : picker));
  }

  const dateSheetOpen = openPicker === "date" || openPicker === "startDate";

  // While the date sheet is open, Back closes the sheet and leaves the editor.
  useEffect(() => {
    if (!dateSheetOpen) return;
    onBackInterceptorChange(() => {
      setOpenPicker(null);
      return true;
    });
    return () => onBackInterceptorChange(null);
  }, [dateSheetOpen, onBackInterceptorChange]);

  function handleDateConfirm(value: string) {
    if (openPicker === "startDate") {
      setStartDate(value);
      setStartTouched(true);
    } else {
      setOnceDate(value);
    }
    setOpenPicker(null);
  }

  function handleStartModeChange(mode: StartMode) {
    setStartMode(mode);
    setStartTouched(true);
  }

  function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError({ key: "errors.classNameRequired" });
      return;
    }
    setNameError(undefined);
    setFormError(undefined);

    // The global default is a separate decision from this class's reminder,
    // and it is not scoped to a series — so it is committed on its own,
    // whichever of the two paths below the class itself takes.
    if (makeReminderDefault) setDefaultReminder({ reminderMinutes });

    /*
     * A class that repeats cannot be saved outright: the same form could
     * mean a change to one lesson, to the rest of the term, or to the whole
     * series, and only the user knows which. It leaves as a draft, and the
     * timetable screen asks. A class that meets once has no series to
     * choose between, so it is written straight through.
     */
    if (existing && existing.basePlacement.recurrenceType !== "once") {
      const pending = createPendingClassEdit({
        occurrence: existing,
        source: "editor",
        effectiveDate: date,
        weekday,
        timeSlotId: timeSlot.id,
        slotSpan,
        name: trimmedName,
        room: room.trim(),
        teacher: teacher.trim(),
        notes: notes.trim(),
        // Colour goes through the draft like every other course field, so it
        // is scoped by the same question and rebased by the same rules.
        appearanceId,
        recurrenceType,
        startsOn: schedule.startsOn,
        endsOn: schedule.endsOn,
        // Undefined: the series keeps whatever it already was.
        startsWithTimetable: schedule.startsWithTimetable,
        reminderMinutes,
      });

      const check = validateClassEditDraft(pending.draft);
      if (!check.ok) {
        setFormError(check.error);
        return;
      }
      // Nothing to apply, so nothing to ask about.
      if (draftHasChanges(pending.draft)) onRequestScope(pending);
      onClose();
      return;
    }

    const input: UpsertPlacementInput = {
      placementId: existing?.basePlacement.id,
      weekday,
      timeSlotId: timeSlot.id,
      slotSpan,
      name: trimmedName,
      room,
      teacher,
      notes,
      appearanceId,
      recurrenceType,
      startsOn: schedule.startsOn,
      endsOn: schedule.endsOn,
      startsWithTimetable: schedule.startsWithTimetable ?? true,
      reminderMinutes,
    };
    const result = upsertPlacement(input);

    if (!result.ok && result.overlapWith) {
      setOverlap({ name: result.overlapWith, input });
      return;
    }
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    onClose();
  }

  function handleOverlapConfirm() {
    const pending = overlap;
    setOverlap(null);
    if (!pending) return;
    const result = upsertPlacement(pending.input, { allowOverlap: true });
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    onClose();
  }

  function handleDelete() {
    if (!existing) return;
    Alert.alert(t("classEditor.deleteTitle"), t("classEditor.deleteMessage", { name: existing.course.name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => {
          deletePlacement(existing.basePlacement.id);
          onClose();
        },
      },
    ]);
  }

  return (
    /*
     * A gesture root of its own, and this is not optional.
     *
     * A React Native `Modal` is a separate native window — a Dialog on Android,
     * its own view controller on iOS — so nothing inside it is a descendant of
     * the `GestureHandlerRootView` in the root layout. Gesture Handler
     * recognisers mounted in here are simply never handed the touches, which is
     * why the month pager's horizontal swipe stopped working the moment the date
     * fields moved into this editor: the pager was unchanged and correct, and it
     * was not receiving anything. It worked on the old term screen because that
     * was an ordinary pushed screen, inside the root.
     */
    <GestureHandlerRootView style={styles.flex}>
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={["top", "left", "right", "bottom"]}>
      <View
        style={[
          styles.headerRow,
          {
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            backgroundColor: colors.headerBackground,
            borderBottomWidth: borderWidth.thin,
            borderColor: colors.divider,
            gap: spacing.sm,
          },
        ]}
      >
        {/* Both header actions are full 44-point targets with generous
            retention: these are the two presses in the app it is least
            acceptable to lose, and a short word of text is a small thing to
            aim at. */}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.cancel")}
          hitSlop={8}
          pressRetentionOffset={{ top: 20, bottom: 20, left: 20, right: 20 }}
          style={({ pressed }) => [styles.headerAction, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Text style={[typography.label, { color: colors.textSecondary }]}>{t("common.cancel")}</Text>
        </Pressable>
        {/* The title takes what is left between the two actions and centres in
            it, so "Kurs bearbeiten" cannot push Save off the row. */}
        <Text style={[typography.subtitle, styles.headerTitle, { color: colors.textPrimary }]} numberOfLines={1}>
          {existing ? t("classEditor.editTitle") : t("classEditor.newTitle")}
        </Text>
        <Pressable
          onPress={handleSave}
          accessibilityRole="button"
          accessibilityLabel={t("common.save")}
          hitSlop={8}
          pressRetentionOffset={{ top: 20, bottom: 20, left: 20, right: 20 }}
          style={({ pressed }) => [styles.headerAction, styles.headerActionEnd, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Text style={[typography.label, { color: colors.accentStrong, fontWeight: "700" }]}>{t("common.save")}</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[{ padding: spacing.lg }, styles.readableColumn]}
        >
          {/* When and how long, as a subtitle: it is what this form is about,
              not one of the things it asks for. */}
          <Text style={[typography.body, { color: colors.textSecondary }]}>{slotText}</Text>

          <FormSection>
          <TextField
            label={t("classEditor.name")}
            value={name}
            onChangeText={setName}
            autoFocus={!existing}
            error={nameError ? t(nameError.key, nameError.params) : undefined}
            placeholder={t("classEditor.namePlaceholder")}
          />
          <TextField
            label={t("classEditor.room")}
            value={room}
            onChangeText={setRoom}
            placeholder={t("common.optional")}
          />

          {/* Above the fold, next to the room: a class's colour is how it is
              recognised on the grid, not one of the details worth folding
              away. Its swatch previews immediately; nothing is written until
              Save. */}
          <ClassColorField
            value={appearanceId}
            onChange={setAppearanceId}
            expanded={openPicker === "color"}
            onToggle={() => togglePicker("color")}
          />

          {/* Compact and above the fold: a reminder is part of what a class
              is, not one of the details worth folding away. */}
          <ReminderField
            label={t("classEditor.reminder")}
            value={reminderMinutes}
            onChange={setReminderMinutes}
            helperText={
              remindersUnavailable
                ? t("reminders.unavailable")
                : remindersBlocked
                ? t("classEditor.remindersBlocked")
                : remindersUnasked
                  ? t("reminders.permissionExplainer")
                  : undefined
            }
          />

          {/* Inside the group, not after it: it is a row about the row above
              it, and standing outside the run of hairlines made it read as a
              stray control that belonged to the page rather than to the
              reminder. */}
          {reminderDiffersFromDefault ? (
            <SwitchRow
              label={t("classEditor.useAsDefaultReminder")}
              description={t("classEditor.currentDefaultReminder", {
                value: format.reminderValue(defaultReminderMinutes),
              })}
              value={makeReminderDefault}
              onValueChange={setMakeReminderDefault}
            />
          ) : null}
          </FormSection>

          <Text style={[typography.caption, { color: colors.textSecondary, marginTop: spacing.lg }]}>
            {summaryText}
          </Text>

          <Pressable
            onPress={() => setMoreDetailsOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={moreDetailsOpen ? t("classEditor.hideMoreDetails") : t("classEditor.showMoreDetails")}
            hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}
            pressRetentionOffset={{ top: 16, bottom: 16, left: 24, right: 24 }}
            style={({ pressed }) => [styles.disclosure, { marginBottom: spacing.sm, opacity: pressed ? 0.5 : 1 }]}
          >
            <Text style={[typography.label, { color: colors.accentStrong }]}>
              {moreDetailsOpen ? t("classEditor.hideDetails") : t("classEditor.moreDetails")}
            </Text>
          </Pressable>

          {moreDetailsOpen ? (
            <FormSection>
              <TextField
                label={t("classEditor.teacher")}
                value={teacher}
                onChangeText={setTeacher}
                placeholder={t("common.optional")}
              />
              <TextField
                label={t("classEditor.notes")}
                value={notes}
                onChangeText={setNotes}
                placeholder={t("common.optional")}
                multiline
              />

              <ChoiceRowField
                label={t("classEditor.recurrence")}
                value={recurrenceType}
                options={RECURRENCE_OPTIONS}
                onChange={setRecurrenceType}
                sheetTitle={t("recurrence.label")}
              />

              {/* A one-off's date is the lesson itself. Opens the date sheet
                  over the form. */}
              {schedule.dateField === "occurrenceDate" ? (
                <DateField label={t("classEditor.date")} value={onceDate} onPress={() => setOpenPicker("date")} />
              ) : null}

              {/* A repeating class starts with the timetable unless the user
                  says otherwise. Choosing a date stops everything before its
                  first lesson — the grid, reminders, the clash check and the
                  calendar export all read the same bound. */}
              {isOneOff ? null : (
                <ChoiceRowField
                  label={t("classEditor.starts")}
                  value={startMode}
                  options={START_OPTIONS}
                  onChange={handleStartModeChange}
                  sheetTitle={t("classEditor.starts")}
                />
              )}
              {!isOneOff && startMode === "date" ? (
                <DateField label={t("classEditor.startDate")} value={startDate} onPress={() => setOpenPicker("startDate")} />
              ) : null}
            </FormSection>
          ) : null}

          {formError ? (
            <Text style={[typography.caption, { color: colors.danger, marginBottom: spacing.md }]}>
              {t(formError.key, formError.params)}
            </Text>
          ) : null}

          {existing ? (
            <View style={{ marginTop: spacing.md, borderTopWidth: borderWidth.thin, borderColor: colors.divider, paddingTop: spacing.lg, gap: spacing.md }}>
              {/* Beside the class rather than hidden in the grid: a slot that
                  already holds a class cannot be tapped "empty", and this is
                  the plain way to put a second one next to it. */}
              {onAddAnother ? (
                <Button label={t("classEditor.addAnotherHere")} variant="secondary" onPress={onAddAnother} />
              ) : null}
              <Button label={t("classEditor.deleteClass")} variant="destructive" onPress={handleDelete} />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>

      {/* Over the whole editor and still inside its gesture root, which is
          what keeps the month pager's swipe working in here. */}
      {dateSheetOpen ? (
        <DatePickerSheet
          title={openPicker === "startDate" ? t("classEditor.startDate") : t("classEditor.date")}
          value={openPicker === "startDate" ? startDate : onceDate}
          note={openPicker === "startDate" ? t("classEditor.startDateNote") : undefined}
          onCancel={() => setOpenPicker(null)}
          onConfirm={handleDateConfirm}
        />
      ) : null}

      {overlap ? (
        <ConfirmDialog
          title={t("overlap.title")}
          message={t("overlap.message", { name: overlap.name })}
          confirmLabel={existing ? t("overlap.saveAnyway") : t("overlap.addAnyway")}
          onConfirm={handleOverlapConfirm}
          onCancel={() => setOverlap(null)}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  desktopRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  desktopCard: {
    width: "100%",
    maxWidth: 560,
    height: "100%",
    maxHeight: 860,
    overflow: "hidden",
    ...DESKTOP_CARD_SHADOW,
  },
  // The column every form screen keeps to: a no-op on a phone, and what stops
  // a tablet's editor stretching a label and its value across the screen.
  readableColumn: {
    width: "100%",
    maxWidth: READABLE_COLUMN_WIDTH,
    alignSelf: "center",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
  },
  headerAction: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
  },
  headerActionEnd: {
    alignItems: "flex-end",
  },
  disclosure: {
    minHeight: 44,
    justifyContent: "center",
  },
});

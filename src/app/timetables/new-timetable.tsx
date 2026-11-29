import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";

import { DateField } from "@/components/DateField";
import { goBack } from "@/components/goBack";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { FormSection } from "@/components/FormSection";
import { OnboardingNav } from "@/components/OnboardingNav";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ScreenHeader } from "@/components/ScreenHeader";
import { TextField } from "@/components/TextField";
import { WeekdayChips } from "@/components/WeekdayChips";
import { ImportPreviewDialog } from "@/features/timetables/ImportPreviewDialog";
import { SetupIntro } from "@/features/timetables/SetupIntro";
import { daysLabel } from "@/features/timetables/summary";
import { useImportTimetable } from "@/features/timetables/transfer";
import { nextDefaultTimetableName } from "@/domain/timetableName";
import { normalizeVisibleWeekdays, serializeWeekdays, type Weekday } from "@/domain/week";
import { useI18n } from "@/i18n/I18nProvider";
import { useAppState } from "@/state/AppStateContext";
import { defaultTimetableAnchorDate } from "@/state/defaults";
import { MAX_TIMETABLE_NAME_LENGTH } from "@/storage/timetableLifecycle";
import { useTheme } from "@/theme/useTheme";

/**
 * Step one of two: what the timetable is called, when it starts, and which
 * days it has.
 *
 * One date, and no end. The step this replaces asked for a term name, a start
 * date and an *estimated end date*, and the end was a guess the user had to
 * make before they had seen the app — which then quietly decided when their
 * classes stopped. The start is a different kind of answer: it is when the
 * timetable begins, it defaults to this week's Monday so a timetable made on a
 * Wednesday still covers the whole week on screen, and it can be moved later.
 *
 * Nothing is written by this screen. The answers travel to step two as route
 * parameters and the timetable is created there, in one go, which is what
 * makes backing out of either step leave the current timetable completely
 * untouched.
 *
 * ## The second path, on a fresh install
 *
 * This is the *only* screen a first launch can reach: `app/index` redirects
 * here until `onboardingCompleted` is set, so the Timetables screen — and with
 * it the Import action — is behind a timetable the user has not made yet. For
 * somebody whose reason for opening Temelo on a new phone is the `.temelo`
 * backup sitting in their Downloads, that is a dead end: they would have to
 * invent a timetable in order to be allowed to replace it.
 *
 * So when there is no active timetable, Import stands beside Continue as a
 * second way out of this screen. It is offered *only* then, and that condition
 * is the whole of the decision: reached from the Timetables screen with a
 * timetable already active, this is "create another one", the Import action is
 * one screen back where the user just came from, and importing from here would
 * quietly mean something different anyway (an archived copy rather than an
 * active one).
 *
 * The flow behind the button is not a second implementation of anything — it is
 * `useImportTimetable` and `ImportPreviewDialog`, the same hook and the same
 * preview the Timetables screen uses, which is also why "with no active
 * timetable it becomes the active timetable and completes onboarding" needed no
 * new code: that is what `importTimetableSnapshot` already does.
 */
export default function NewTimetableScreen() {
  const { colors, spacing, typography } = useTheme();
  const { t, format } = useI18n();
  const { state, readArchivedTimetables } = useAppState();

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(defaultTimetableAnchorDate);
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  // Seeded from whatever the current settings show, as the preset was.
  const [visibleWeekdays, setVisibleWeekdays] = useState<Weekday[]>(state.settings.visibleWeekdays);
  const daysUsable = normalizeVisibleWeekdays(visibleWeekdays) !== null;
  /** Every archived name, so the placeholder can say which number is free. */
  const [archivedNames, setArchivedNames] = useState<string[]>([]);

  const importing = useImportTimetable();

  useEffect(() => {
    let cancelled = false;
    void readArchivedTimetables().then((list) => {
      if (!cancelled) setArchivedNames(list.map((entry) => entry.name));
    });
    return () => {
      cancelled = true;
    };
  }, [readArchivedTimetables]);

  const current = state.timetable;

  /*
   * The name a blank field would actually produce — "Timetable1",
   * "Расписание1" — rather than the bare word, which was a number out from
   * what the user then saw on the next screen.
   *
   * A preview only: the real name is chosen inside the transaction that
   * creates the timetable, against the names that exist at that moment. The
   * current timetable is archived rather than removed by this flow, so its
   * name is taken too.
   */
  const namePlaceholder = nextDefaultTimetableName(t("timetables.defaultName"), [
    ...(current ? [current.name] : []),
    ...archivedNames,
  ]);

  function handleImportConfirm() {
    void importing.confirm().then((result) => {
      if (!result?.ok) return;
      /*
       * Straight to the grid. With nothing active before the import, the
       * imported timetable *is* the user's timetable now — `importTimetable`
       * activated it and set `onboardingCompleted` in the same transaction —
       * and leaving them on a setup form they no longer need to fill in would
       * read as the import not having worked.
       *
       * `dismissAll` is guarded because this screen can be the whole stack: on
       * a first launch `app/index` redirects here and there is nothing behind
       * it to dismiss.
       */
      if (router.canDismiss()) router.dismissAll();
      router.replace("/timetable");
    });
  }

  function handleContinue() {
    const days = normalizeVisibleWeekdays(visibleWeekdays);
    if (!days) return;
    // Blank travels as blank. The name is only generated when the timetable
    // is actually created, so walking back out of the flow reserves nothing.
    router.push({
      pathname: "/timetables/new-academic-day",
      params: { name: name.trim(), startDate, visibleWeekdays: serializeWeekdays(days) },
    });
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Back at the top-left like every pushed screen. On first launch there
          is nothing to go back to, and the header keeps the slot empty. */}
      <ScreenContainer
        desktopCard
        header={
          <ScreenHeader
            title={t("timetables.createTitle")}
            onBack={router.canGoBack() ? () => goBack("/timetable") : undefined}
            accessibilityBackLabel={t("common.back")}
          />
        }
      >
        {/* A welcome only on the very first launch: creating a second
            timetable later is not a first meeting. */}
        <SetupIntro
          step={1}
          description={t("timetables.createSubtitle")}
          welcome={!state.settings.onboardingCompleted}
        />

        {/*
         * Said once, at the start, in plain terms: the timetable they are using
         * is archived *when the new one is created*, and not a moment sooner.
         * The promise is worth stating up front because the alternative is a
         * user who abandons the flow halfway and then has to go and check.
         */}
        {current ? (
          <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.md }]}>
            {t("timetables.createReplaceNotice", { name: current.name })}
          </Text>
        ) : null}

        <FormSection card>
          {/* Optional. The placeholder is the name a blank field becomes, so
              leaving it empty is visibly a choice rather than an omission. */}
          <TextField
            label={t("onboarding.timetableName")}
            value={name}
            onChangeText={setName}
            placeholder={namePlaceholder}
            helperText={t("timetables.nameOptionalHint")}
            autoFocus
            maxLength={MAX_TIMETABLE_NAME_LENGTH}
          />
          <DateField label={t("timetables.startsOn")} value={startDate} onPress={() => setStartSheetOpen(true)} />
        </FormSection>

        {/*
         * Inline rather than folded into a row that opens a sheet — one tap
         * deep, not two — and as the app menu's row of day chips at a thumb's
         * height, so the question looks the same wherever it is asked. The
         * last day on cannot be switched off, so there is no "choose at least
         * one day" error to show. The line under the chips says the answer in
         * words ("Mon–Fri").
         */}
        <FormSection title={t("timetables.days")} card>
          <View style={{ paddingVertical: spacing.md, gap: spacing.sm }}>
            <WeekdayChips size="large" value={visibleWeekdays} onChange={setVisibleWeekdays} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {daysLabel(t, format, visibleWeekdays)}
            </Text>
          </View>
        </FormSection>

        {/* Import only with nothing active — see the note at the top. The
            secondary action, apart from Continue rather than its other half:
            the ordinary way forward and the way out for somebody who already
            has their timetable in a file are not one decision. A phone puts it
            under Continue, a desktop at the other end of the button row. */}
        <OnboardingNav
          onContinue={handleContinue}
          continueDisabled={importing.busy || !daysUsable}
          secondary={
            current
              ? undefined
              : { label: t("transfer.importAction"), onPress: importing.choose, disabled: importing.busy }
          }
        />
        {/* Only while the preview is closed: an error raised by the
            confirmation belongs in the dialog the user is looking at. */}
        {!current && importing.error && !importing.pending ? (
          <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.xs }]}>
            {t(importing.error.key, importing.error.params)}
          </Text>
        ) : null}
      </ScreenContainer>

      {importing.pending ? (
        <ImportPreviewDialog
          pending={importing.pending}
          busy={importing.busy}
          error={importing.error ? t(importing.error.key, importing.error.params) : undefined}
          onConfirm={handleImportConfirm}
          onCancel={importing.cancel}
        />
      ) : null}

      {startSheetOpen ? (
        <DatePickerSheet
          title={t("timetables.startDateTitle")}
          value={startDate}
          onCancel={() => setStartSheetOpen(false)}
          onConfirm={(value) => {
            setStartDate(value);
            setStartSheetOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

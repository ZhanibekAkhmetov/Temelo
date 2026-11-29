import { useState } from "react";
import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { OnboardingNav } from "@/components/OnboardingNav";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ScreenHeader } from "@/components/ScreenHeader";
import { goBack } from "@/components/goBack";
import type { DomainError } from "@/domain/errors";
import { parseWeekdays, type Weekday } from "@/domain/week";
import { AcademicDayFields, isUsableAcademicDay } from "@/features/timetables/AcademicDayFields";
import { SetupIntro } from "@/features/timetables/SetupIntro";
import { useI18n } from "@/i18n/I18nProvider";
import { DEFAULT_SETTINGS, timetableStartDateFrom } from "@/state/defaults";
import { useAppState, type AcademicDayConfigInput } from "@/state/AppStateContext";
import { useTheme } from "@/theme/useTheme";

/** The days from step one; a parameter is input, so anything unusable is the default. */
function visibleWeekdaysFrom(value: unknown): Weekday[] {
  return parseWeekdays(typeof value === "string" ? value : null) ?? DEFAULT_SETTINGS.visibleWeekdays;
}

/**
 * Step two of two: the academic day, and the press that actually creates the
 * timetable.
 *
 * This is the only screen in the flow that writes anything, and it writes
 * everything at once — the new timetable, and the archiving of the old one, in
 * a single storage transaction. Up to the moment Create is pressed the user's
 * current timetable has not been touched, so backing out of here, or out of
 * step one, costs them nothing.
 *
 * The answers from step one arrive as route parameters rather than through
 * a draft held in app state. A draft would be a fifth thing the store had to
 * own, would survive being abandoned, and would need clearing on every exit
 * path; parameters are gone the moment the screen is.
 */
export default function NewAcademicDayScreen() {
  const { colors, spacing, typography } = useTheme();
  const { t } = useI18n();
  const { state, createNewTimetable } = useAppState();
  const params = useLocalSearchParams<{ name?: string; startDate?: string; visibleWeekdays?: string }>();

  const name = typeof params.name === "string" ? params.name : "";
  // Checked, because a route parameter is input: anything that is not a real
  // date becomes this week's Monday rather than a timetable that never starts.
  const startDate = timetableStartDateFrom(params.startDate);
  const visibleWeekdays = visibleWeekdaysFrom(params.visibleWeekdays);

  const [academicDay, setAcademicDay] = useState<AcademicDayConfigInput>({
    academicDayStart: DEFAULT_SETTINGS.academicDayStart,
    defaultLessonDurationMinutes: DEFAULT_SETTINGS.defaultLessonDurationMinutes,
    defaultBreakDurationMinutes: DEFAULT_SETTINGS.defaultBreakDurationMinutes,
    slotCount: DEFAULT_SETTINGS.slotCount,
  });
  const [formError, setFormError] = useState<DomainError | undefined>();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const current = state.timetable;

  /*
   * Creating while another timetable is active archives that one, so the press
   * that does it is confirmed — the same dialog Restore uses, for the same
   * swap. Step one said so up front; this is the moment it actually happens.
   * With nothing active there is nothing to replace, and nothing to ask.
   */
  function handleCreatePress() {
    if (current) setConfirmOpen(true);
    else handleCreate();
  }

  function handleCreate() {
    setConfirmOpen(false);
    setFormError(undefined);
    setBusy(true);
    const defaultName = t("timetables.defaultName");
    void createNewTimetable({ name, defaultName, startDate, visibleWeekdays, academicDay }).then((result) => {
      setBusy(false);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      /*
       * Clear the whole flow off the stack before replacing it, so none of the
       * setup screens is left underneath the timetable — a back gesture used
       * to walk through them one by one and never reach the end.
       */
      router.dismissAll();
      router.replace("/timetable");
    });
  }

  return (
    <View style={{ flex: 1 }}>
    <ScreenContainer
      desktopCard
      header={
        <ScreenHeader
          title={t("onboarding.academicDayTitle")}
          onBack={() => goBack("/timetables/new-timetable")}
          accessibilityBackLabel={t("common.back")}
        />
      }
    >
      <SetupIntro step={2} description={t("onboarding.academicDaySubtitle")} />

      <AcademicDayFields value={academicDay} onChange={setAcademicDay} />

      {formError ? (
        <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.sm }]}>
          {t(formError.key, formError.params)}
        </Text>
      ) : null}

      <OnboardingNav
        onContinue={handleCreatePress}
        continueLabel={t("timetables.createFinish")}
        continueDisabled={busy || !isUsableAcademicDay(academicDay)}
      />
    </ScreenContainer>

      {confirmOpen && current ? (
        <ConfirmDialog
          title={t("timetables.createConfirmTitle")}
          message={t("timetables.createConfirmMessage", { current: current.name })}
          confirmLabel={t("timetables.createConfirm")}
          onConfirm={handleCreate}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </View>
  );
}

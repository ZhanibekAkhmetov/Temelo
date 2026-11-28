import { useState } from "react";
import { View } from "react-native";
import { Redirect, router } from "expo-router";

import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ScreenHeader } from "@/components/ScreenHeader";
import { goBack } from "@/components/goBack";
import { HapticsDiagnostics } from "@/features/diagnostics/HapticsDiagnostics";
import { RemindersDiagnostics } from "@/features/diagnostics/RemindersDiagnostics";
import { StorageDiagnostics } from "@/features/diagnostics/StorageDiagnostics";
import { useI18n } from "@/i18n/I18nProvider";
import { useAppState } from "@/state/AppStateContext";
import { useTheme } from "@/theme/useTheme";

/**
 * Development tools: the sample timetable and the diagnostics.
 *
 * Reached only from the "Developer" link at the foot of the app menu, which a
 * release build does not draw. `__DEV__` is compiled out of a release, so the
 * route itself sends anyone who types its address in a production web build
 * back to the app. Every real setting lives in the app menu (`AppMenu`).
 *
 * The sample timetable is invented placeholder data for exercising gestures;
 * it is not offered to real users.
 */
export default function DeveloperScreen() {
  const { spacing } = useTheme();
  const { t } = useI18n();
  const { loadSampleTimetable } = useAppState();
  const [confirming, setConfirming] = useState(false);

  if (!__DEV__) return <Redirect href="/" />;

  function confirmLoadSample() {
    setConfirming(false);
    loadSampleTimetable();
    router.dismissAll();
  }

  return (
    <ScreenContainer
      header={
        <ScreenHeader
          title={t("settings.developer")}
          onBack={() => goBack("/")}
          accessibilityBackLabel={t("common.back")}
        />
      }
    >
      <View style={{ gap: spacing.md, marginBottom: spacing.lg }}>
        <Button label={t("settings.loadSample")} variant="secondary" onPress={() => setConfirming(true)} />
        <StorageDiagnostics />
        <HapticsDiagnostics />
        <RemindersDiagnostics />
      </View>

      {confirming ? (
        <ConfirmDialog
          title={t("settings.loadSampleTitle")}
          message={t("settings.loadSampleMessage")}
          confirmLabel={t("settings.loadSampleConfirm")}
          onConfirm={confirmLoadSample}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </ScreenContainer>
  );
}

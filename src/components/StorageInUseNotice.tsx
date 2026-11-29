import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { useI18n } from "@/i18n/I18nProvider";
import { useTheme } from "@/theme/useTheme";
import { reloadApp } from "@/util/storageClaim";

/**
 * What a browser tab shows once the app has moved to another tab.
 *
 * Usually this tab handed the database to a newer one (see
 * `util/storageClaim.web.ts`) — a share link opened while Temelo was already
 * open — and rarely it is a new tab whose request went unanswered. Either way
 * this one has nothing it could safely show or save. Words, not an error
 * screen: nothing is broken, the timetable is saved and one tab away. The
 * button takes the app back: a reload is a new tab asking for the database,
 * and the tab that has it hands it over.
 *
 * Drawn by `BootGate` in place of the navigator, so it paints its own
 * background. Unreachable on a phone.
 */
export function StorageInUseNotice() {
  const { colors, spacing, typography } = useTheme();
  const { t } = useI18n();

  return (
    <View style={[styles.container, { backgroundColor: colors.background, padding: spacing.xl, gap: spacing.md }]}>
      <Text style={[typography.title, styles.centered, { color: colors.textPrimary }]}>
        {t("storageInUse.title")}
      </Text>
      <Text
        style={[typography.body, styles.centered, { color: colors.textSecondary, marginBottom: spacing.md }]}
      >
        {t("storageInUse.body")}
      </Text>
      <View style={styles.actions}>
        <Button label={t("storageInUse.reload")} variant="primary" onPress={reloadApp} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  centered: {
    textAlign: "center",
    maxWidth: 420,
  },
  // Centred under the text at up to 320 wide — `stretch` here used to pin the
  // capped button to the left edge of a wide window.
  actions: {
    maxWidth: 320,
    width: "100%",
  },
});

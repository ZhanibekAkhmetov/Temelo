import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AboutSection } from "@/features/settings/AboutSection";
import { useI18n } from "@/i18n/I18nProvider";
import { useAppState } from "@/state/AppStateContext";
import { useTheme } from "@/theme/useTheme";

/** Lifts the card off the scrim. */
const CARD_SHADOW = "0px 8px 24px rgba(0, 0, 0, 0.25)";

/**
 * About Temelo, as a small dialog over the week — and the one irreversible
 * action the app holds, deleting everything, which has no other home: the menu
 * is for choices that can be changed back.
 *
 * Opened from the foot of the app menu, on a phone and on a desktop alike. The
 * delete button is the last thing in it and asks again before it does anything.
 */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  const { colors, spacing, radii, borderWidth } = useTheme();
  const { t } = useI18n();
  const { deleteAllData } = useAppState();
  const [confirming, setConfirming] = useState(false);

  function confirmReset() {
    setConfirming(false);
    onClose();
    deleteAllData();
    router.replace("/timetables/new-timetable");
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { padding: spacing.lg }]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.divider,
              borderWidth: borderWidth.thin,
              borderRadius: radii.lg * 1.4,
            },
          ]}
        >
          <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
            <AboutSection />
            <View style={[styles.actions, { marginTop: spacing.xl, gap: spacing.sm }]}>
              <View style={styles.action}>
                <Button label={t("settings.reset")} variant="destructive" onPress={() => setConfirming(true)} />
              </View>
              <View style={styles.action}>
                <Button label={t("common.close")} variant="secondary" onPress={onClose} />
              </View>
            </View>
          </ScrollView>
        </View>
      </View>

      {confirming ? (
        <ConfirmDialog
          destructive
          title={t("settings.resetTitle")}
          message={t("settings.resetMessage")}
          confirmLabel={t("settings.resetConfirm")}
          onConfirm={confirmReset}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "90%",
    boxShadow: CARD_SHADOW,
  },
  // Side by side while both fit; stacked, full width, on a narrow phone where
  // "Alle Daten löschen" and "Schließen" would not.
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  action: {
    flexGrow: 1,
    flexBasis: 160,
  },
});

import { Image, StyleSheet, Text, View } from "react-native";

import { useI18n } from "@/i18n/I18nProvider";
import { useTheme } from "@/theme/useTheme";

/** The creation flow has two steps: the timetable, then its academic day. */
const SETUP_STEPS = 2;

interface SetupIntroProps {
  /** Which of the two steps this is, from 1. */
  step: number;
  /** What this step asks, in a sentence. */
  description: string;
  /** Greet a new user: only on the very first launch, before anything is set up. */
  welcome?: boolean;
}

/**
 * The top of each creation step: a welcome on the very first launch, where to
 * the flow is ("Step 1 of 2" over a two-part bar), and what this step asks.
 *
 * The welcome is for someone who has just installed or opened Temelo and is
 * looking at a form with no idea yet what the app is: the mark, one line on
 * what it is, and that everything can be changed later — the promise that
 * makes a short form feel safe to fill in quickly. Creating a second timetable
 * later skips it.
 */
export function SetupIntro({ step, description, welcome = false }: SetupIntroProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const { t } = useI18n();
  const progress = t("onboarding.step", { step, total: SETUP_STEPS });

  return (
    <View style={{ gap: spacing.md }}>
      {welcome ? (
        <View style={[styles.welcome, { gap: spacing.md, marginBottom: spacing.md }]}>
          <Image
            source={require("@/assets/branding/icon.png")}
            style={[styles.mark, { borderRadius: radii.lg * 1.4 }]}
            accessibilityIgnoresInvertColors
          />
          <View style={styles.flex}>
            <Text style={[typography.title, { color: colors.textPrimary }]} accessibilityRole="header">
              {t("onboarding.welcomeTitle")}
            </Text>
            <Text style={[typography.body, { color: colors.textSecondary, marginTop: 2 }]}>
              {t("onboarding.welcomeBody")}
            </Text>
          </View>
        </View>
      ) : null}

      <View accessible accessibilityLabel={progress} style={{ gap: spacing.xs + 2 }}>
        <View style={[styles.bar, { gap: spacing.xs }]}>
          {Array.from({ length: SETUP_STEPS }, (_, index) => (
            <View
              key={index}
              style={[styles.segment, { backgroundColor: index < step ? colors.accent : colors.divider }]}
            />
          ))}
        </View>
        <Text style={[typography.caption, styles.progressText, { color: colors.textMuted }]}>{progress}</Text>
      </View>

      <Text style={[typography.body, { color: colors.textSecondary }]}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  welcome: {
    flexDirection: "row",
    alignItems: "center",
  },
  mark: {
    width: 52,
    height: 52,
  },
  bar: {
    flexDirection: "row",
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  progressText: {
    fontWeight: "600",
    letterSpacing: 0.4,
  },
});

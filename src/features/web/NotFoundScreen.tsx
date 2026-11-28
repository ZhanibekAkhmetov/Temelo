import { Text, View } from "react-native";
import { router } from "expo-router";

import { Button } from "@/components/Button";
import { DocumentTitle } from "@/components/DocumentTitle";
import { ScreenContainer } from "@/components/ScreenContainer";
import { useI18n } from "@/i18n/I18nProvider";
import { useTheme } from "@/theme/useTheme";

/**
 * What a web address the app has no screen for shows: a mistyped link, or one
 * from an older version of the site.
 *
 * In the app's own words and colours rather than the router's developer page,
 * and with one way on — into Temelo, which decides for itself whether that is
 * setup or the week. Nothing has gone wrong with the user's data, and the page
 * says so.
 */
export function NotFoundScreen() {
  const { colors, spacing, typography } = useTheme();
  const { t } = useI18n();

  function openApp() {
    if (router.canDismiss()) router.dismissAll();
    router.replace("/");
  }

  return (
    <ScreenContainer desktopCard>
      <DocumentTitle title={t("notFound.title")} />
      <View style={{ marginTop: spacing.xxl, gap: spacing.lg }}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.textPrimary }]}>
          {t("notFound.title")}
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>{t("notFound.message")}</Text>
        <Button label={t("sharedLink.openApp")} variant="primary" onPress={openApp} />
      </View>
    </ScreenContainer>
  );
}

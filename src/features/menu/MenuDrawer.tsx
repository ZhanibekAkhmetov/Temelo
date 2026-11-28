import { useEffect } from "react";
import { BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  runOnJS,
  SlideInLeft,
  SlideOutLeft,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppMenu } from "@/features/menu/AppMenu";
import { useI18n } from "@/i18n/I18nProvider";
import { useTheme } from "@/theme/useTheme";

/** Never wider than this, so a tablet's drawer is still a drawer and not a page. */
const MAX_DRAWER_WIDTH = 360;
/** The strip of week left visible beside an open drawer — what to tap to close it. */
const MIN_EXPOSED_WIDTH = 48;
const PADDING = 16;
/** A flick at least this fast to the left closes the drawer whatever its distance. */
const CLOSE_VELOCITY = 600;
/** Lifts the drawer off the week; the scrim does the rest. */
const DRAWER_SHADOW = "0px 0px 24px rgba(0, 0, 0, 0.3)";

interface MenuDrawerProps {
  open: boolean;
  onClose: () => void;
  today: string;
  onSelectDate: (isoDate: string) => void;
  onOpenAbout: () => void;
}

/**
 * The app menu as a drawer, for a phone and for a browser window too narrow for
 * the desktop sidebar.
 *
 * It holds exactly what the desktop sidebar holds (`AppMenu`), so the phone app
 * and the web app have one menu. It slides in from the leading edge over the
 * week, which stays drawn under a scrim — tap it, the close button, Android's
 * Back or Escape, or swipe the drawer away, and the week is where it was.
 *
 * Drawn as a layer of the timetable screen rather than as a native `Modal`, so
 * the pickers the menu opens (language, reminder) stack above it as ordinary
 * modals, and leaving for another screen is an ordinary push from the screen
 * underneath. Picking a date or opening a screen closes it first.
 */
export function MenuDrawer({ open, onClose, today, onSelectDate, onOpenAbout }: MenuDrawerProps) {
  const { colors, spacing, typography } = useTheme();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const panelWidth = Math.min(MAX_DRAWER_WIDTH, width - MIN_EXPOSED_WIDTH);

  // How far a finger has dragged the open drawer back towards the edge.
  const dragX = useSharedValue(0);
  useEffect(() => {
    if (open) dragX.set(0);
  }, [dragX, open]);

  // Back on Android and Escape in a browser close the drawer, and only while
  // it is open — otherwise they keep meaning what they always mean.
  useEffect(() => {
    if (!open) return undefined;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    let removeKey: (() => void) | undefined;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose();
      };
      window.addEventListener("keydown", onKeyDown);
      removeKey = () => window.removeEventListener("keydown", onKeyDown);
    }
    return () => {
      back.remove();
      removeKey?.();
    };
  }, [onClose, open]);

  // Horizontal only, so the menu's own vertical scroll keeps working.
  const swipeAway = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      dragX.set(Math.min(0, event.translationX));
    })
    .onEnd((event) => {
      if (event.translationX < -panelWidth / 3 || event.velocityX < -CLOSE_VELOCITY) {
        runOnJS(onClose)();
      } else {
        dragX.set(withTiming(0, { duration: 160 }));
      }
    });

  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.get() }] }));

  function selectDate(date: string) {
    onClose();
    onSelectDate(date);
  }

  function openAbout() {
    onClose();
    onOpenAbout();
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.passThrough]}>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(180)}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("menu.close")}
          />
        </Animated.View>
      ) : null}

      {open ? (
        <Animated.View
          entering={SlideInLeft.duration(240)}
          exiting={SlideOutLeft.duration(200)}
          style={[styles.panel, { width: panelWidth }]}
        >
          <GestureDetector gesture={swipeAway}>
            <Animated.View
              accessibilityViewIsModal
              style={[
                styles.flex,
                dragStyle,
                {
                  backgroundColor: colors.background,
                  boxShadow: DRAWER_SHADOW,
                  paddingTop: insets.top,
                  paddingLeft: insets.left,
                },
              ]}
            >
              <View style={[styles.header, { paddingHorizontal: PADDING, gap: spacing.sm }]}>
                <Image source={require("@/assets/branding/icon.png")} style={styles.logo} accessibilityIgnoresInvertColors />
                <Text style={[styles.brandName, { color: colors.textPrimary }]} accessibilityRole="header">
                  Temelo
                </Text>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel={t("menu.close")}
                  hitSlop={8}
                  style={({ pressed }) => [styles.close, { backgroundColor: pressed ? colors.surfaceMuted : "transparent" }]}
                >
                  <Text style={[typography.subtitle, { color: colors.textSecondary }]}>✕</Text>
                </Pressable>
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                  paddingHorizontal: PADDING,
                  paddingTop: spacing.xs,
                  paddingBottom: PADDING + insets.bottom,
                }}
              >
                <AppMenu
                  touch
                  width={panelWidth - insets.left - PADDING * 2}
                  today={today}
                  onSelectDate={selectDate}
                  onOpenAbout={openAbout}
                  onLeave={onClose}
                />
              </ScrollView>
            </Animated.View>
          </GestureDetector>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  passThrough: {
    pointerEvents: "box-none",
  },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    height: 56,
  },
  logo: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandName: {
    flex: 1,
    fontSize: 19,
    fontWeight: "500",
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});

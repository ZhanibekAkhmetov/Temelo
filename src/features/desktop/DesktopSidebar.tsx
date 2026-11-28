import { ScrollView, StyleSheet } from "react-native";

import { AppMenu } from "@/features/menu/AppMenu";
import { useTheme } from "@/theme/useTheme";

/** Wide enough for a seven-column month and a three-way segmented control. */
export const DESKTOP_SIDEBAR_WIDTH = 296;
const SIDEBAR_PADDING = 16;

interface DesktopSidebarProps {
  today: string;
  /** Called with any date; the week containing it is shown. */
  onSelectDate: (isoDate: string) => void;
  onOpenAbout: () => void;
}

/**
 * The desktop's left-hand column: the app menu, beside the week.
 *
 * A desktop has room next to the grid, so the menu stays open there and its
 * settings take effect in plain view. On a phone the same menu is a drawer —
 * see `AppMenu` for what is in it and `MenuDrawer` for the drawer.
 */
export function DesktopSidebar({ today, onSelectDate, onOpenAbout }: DesktopSidebarProps) {
  const { colors, borderWidth } = useTheme();

  return (
    <ScrollView
      // The column scrolls only when the window is short; a permanent bright
      // scrollbar down the middle of the app would be the loudest thing on it.
      showsVerticalScrollIndicator={false}
      style={[styles.sidebar, { borderRightWidth: borderWidth.thin, borderColor: colors.divider }]}
      contentContainerStyle={{ padding: SIDEBAR_PADDING }}
    >
      <AppMenu
        touch={false}
        width={DESKTOP_SIDEBAR_WIDTH - SIDEBAR_PADDING * 2}
        today={today}
        onSelectDate={onSelectDate}
        onOpenAbout={onOpenAbout}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: DESKTOP_SIDEBAR_WIDTH,
    flexGrow: 0,
    flexShrink: 0,
  },
});

import { Pressable, StyleSheet, Text, View } from "react-native";

import { ALL_WEEKDAYS_MONDAY_FIRST, type Weekday } from "@/domain/week";
import { useI18n } from "@/i18n/I18nProvider";
import { useTheme } from "@/theme/useTheme";

/** Chip heights: the desktop sidebar, a phone's drawer, and a form of its own. */
const HEIGHTS = { compact: 30, touch: 36, large: 44 } as const;

interface WeekdayChipsProps {
  value: Weekday[];
  /** Called with the new set, Monday first and never empty. */
  onChange: (days: Weekday[]) => void;
  /**
   * `compact` and `touch` are the app menu's (desktop sidebar, phone drawer),
   * with two-letter days; `large` is the creation form's, the full row of a
   * card at a thumb's height, with the short day names.
   */
  size: keyof typeof HEIGHTS;
}

/**
 * The seven days as a row of round toggles, Monday first — which days a
 * timetable shows.
 *
 * One look wherever the question is asked: the app menu and the creation form
 * draw this same row, so a day that is on looks on in both. A tick list was
 * tried in the form and read as neither a list nor a control. The last day
 * that is on cannot be switched off: a timetable shows at least one day, and
 * refusing the tap is clearer than an error under it.
 */
export function WeekdayChips({ value, onChange, size }: WeekdayChipsProps) {
  const { colors, typography, borderWidth } = useTheme();
  const { format } = useI18n();
  const height = HEIGHTS[size];
  const large = size === "large";

  function toggle(day: Weekday) {
    const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day];
    if (next.length === 0) return;
    onChange(ALL_WEEKDAYS_MONDAY_FIRST.filter((d) => next.includes(d)));
  }

  return (
    <View style={[styles.chips, { gap: large ? 6 : 4 }]}>
      {ALL_WEEKDAYS_MONDAY_FIRST.map((day) => {
        const on = value.includes(day);
        const last = on && value.length === 1;
        return (
          <Pressable
            key={day}
            onPress={() => toggle(day)}
            disabled={last}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: last }}
            accessibilityLabel={format.weekdayLong(day)}
            // The chips touch their neighbours, so the slop is vertical only.
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.chip,
              {
                height,
                borderRadius: height / 2,
                borderWidth: borderWidth.thin,
                borderColor: on ? colors.accent : colors.dividerStrong,
                backgroundColor: on ? colors.accentSubtle : pressed || hovered ? colors.surfaceMuted : "transparent",
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                large ? typography.label : typography.caption,
                { color: on ? colors.accentStrong : colors.textSecondary, fontWeight: on ? "600" : "400" },
              ]}
            >
              {large ? format.weekdayShort(day) : format.weekdayNarrow(day)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
  },
  chip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});

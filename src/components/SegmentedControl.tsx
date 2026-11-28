import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme/useTheme";

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/**
 * Two or three mutually exclusive choices side by side, each applied the
 * moment it is chosen.
 *
 * Used where every option fits across at once and the choice is worth seeing
 * without opening anything — the app menu, on a desktop and in the phone's
 * drawer, with the label above it rather than beside it.
 *
 * The narrowest place it is drawn is the desktop sidebar, about 75 points a
 * segment, which is what the padding is cut to: "Системная" and
 * "Горизонтальное" have to fit there in the selected weight.
 */
export function SegmentedControl<T extends string>({ label, value, options, onChange }: SegmentedControlProps<T>) {
  const { colors, radii, typography, borderWidth } = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.track,
        { borderColor: colors.dividerStrong, borderWidth: borderWidth.thin, borderRadius: radii.md },
      ]}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.segment,
              index > 0 && { borderLeftWidth: borderWidth.thin, borderColor: colors.dividerStrong },
              {
                backgroundColor: selected
                  ? colors.accentSubtle
                  : hovered
                    ? colors.surfaceMuted
                    : "transparent",
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              // A last resort on a phone with a large font setting; a browser
              // ignores it and the padding above is what makes the room there.
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[
                typography.label,
                { color: selected ? colors.accentStrong : colors.textSecondary, fontWeight: selected ? "600" : "500" },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    overflow: "hidden",
  },
  segment: {
    flex: 1,
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
});

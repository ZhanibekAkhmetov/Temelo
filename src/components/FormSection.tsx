import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FieldRow, FieldValue } from "@/components/FieldRow";
import { useTheme } from "@/theme/useTheme";

interface FormSectionProps {
  /** Omitted for the first group, which sits directly under the screen title. */
  title?: string;
  /**
   * Draw the rows on a card — the setup flow's look (milestone 14.9), the
   * same surface the app menu groups its controls on. Off by default.
   */
  card?: boolean;
  children: ReactNode;
}

/**
 * One group of form rows, under a quiet heading.
 *
 * The whole of the layout is: a small upper-case heading, then rows that each
 * draw their own hairline underneath. No card, no border around the group, no
 * elevation — a form is a list of things you can change, and every box drawn
 * around part of it is one more edge competing with the values the eye is
 * actually looking for.
 *
 * The heading is `textMuted` and letterspaced rather than large and bold: it
 * has to be findable when scanning down the page and invisible when reading a
 * row, which is the opposite weighting from a title.
 *
 * Used by every form in the app, not only Settings — the academic-day editor
 * and the class editor are the same kind of surface and had drifted into three
 * different answers to the same question.
 *
 * `card` is the exception, and it exists for the first thing a new user sees.
 * The two setup steps drawn as bare rows on an empty page read as unfinished —
 * a name field with no visible field, days as loose tinted bars — so there the
 * rows sit on the app menu's card: the elevated surface, a hairline edge, the
 * menu's corner, the rows' own padding inside. The last row's hairline is
 * tucked under the card's edge instead of doubling it.
 */
export function FormSection({ title, card = false, children }: FormSectionProps) {
  const { colors, spacing, radii, typography, borderWidth } = useTheme();

  return (
    <View style={{ marginTop: title ? spacing.xl : spacing.lg }}>
      {title ? (
        <Text
          style={[
            typography.caption,
            styles.heading,
            { color: colors.textMuted, marginBottom: spacing.xs },
          ]}
        >
          {title.toUpperCase()}
        </Text>
      ) : null}
      {card ? (
        <View
          style={{
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.divider,
            borderWidth: borderWidth.thin,
            borderRadius: radii.lg * 1.4,
            paddingHorizontal: spacing.lg,
            overflow: "hidden",
          }}
        >
          <View style={{ marginBottom: -borderWidth.thin }}>{children}</View>
        </View>
      ) : (
        children
      )}
    </View>
  );
}

interface NavigationRowProps {
  label: string;
  /** The current value, so the row answers its own question without opening. */
  value?: string;
  onPress: () => void;
}

/**
 * A row that opens a screen of its own — the academic-day editor, the term.
 *
 * The same `FieldRow` as everything else, with a chevron after the value to
 * say that tapping it leaves this screen rather than unfolding in place. That
 * distinction is the row's whole job, so it is the only thing that
 * distinguishes it.
 */
export function NavigationRow({ label, value, onPress }: NavigationRowProps) {
  const { colors, spacing, typography } = useTheme();

  return (
    <FieldRow label={label} onPress={onPress} accessibilityLabel={value ? `${label}, ${value}` : label}>
      <View style={[styles.trailing, { gap: spacing.xs }]}>
        {value ? <FieldValue>{value}</FieldValue> : null}
        <Text style={[typography.body, { color: colors.textMuted }]}>›</Text>
      </View>
    </FieldRow>
  );
}

/**
 * Several rows on one quiet surface — the timetables list, drawn with
 * `TimetableSummaryRow`.
 *
 * A group rather than a card per row, and only for lists of *things*: a
 * timetable is an object you open, and a page of them drawn as bare text on
 * the background read as loose lines rather than as a list. One restrained
 * surface — the elevated background, a hairline edge, the app's usual corner —
 * is enough to say "these belong together"; the rows inside keep their own
 * hairlines between them. Forms stay ungrouped: see `FormSection`.
 */
export function ListGroup({ children }: { children: ReactNode }) {
  const { colors, spacing, radii, borderWidth } = useTheme();

  return (
    <View
      style={{
        marginTop: spacing.xs,
        backgroundColor: colors.surfaceElevated,
        borderColor: colors.divider,
        borderWidth: borderWidth.thin,
        borderRadius: radii.lg,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    letterSpacing: 0.8,
    fontWeight: "600",
  },
  trailing: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
  },
});

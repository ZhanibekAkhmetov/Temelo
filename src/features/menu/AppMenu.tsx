import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";

import { CalendarMonth } from "@/components/CalendarMonth";
import { ChoiceRowField } from "@/components/ChoiceRowField";
import { ReminderField } from "@/components/ReminderField";
import { SegmentedControl } from "@/components/SegmentedControl";
import { addMonthsIso } from "@/domain/calendar";
import { ALL_WEEKDAYS_MONDAY_FIRST, type Weekday } from "@/domain/week";
import { useReminderStatus } from "@/features/reminders/useReminderStatus";
import { reminderHelperKey, useSettingOptions } from "@/features/settings/options";
import { shapeOfActive, timetableSummary } from "@/features/timetables/summary";
import { useI18n } from "@/i18n/I18nProvider";
import { useAppState } from "@/state/AppStateContext";
import { useTheme } from "@/theme/useTheme";

/** Inside a card, around its controls. */
export const MENU_CARD_PADDING = 14;

interface AppMenuProps {
  /** The width the month is drawn at: the menu's content width. */
  width: number;
  /**
   * Thumb-sized day cells, for the phone's drawer. The desktop sidebar is aimed
   * at with a pointer and keeps the compact month, which leaves room under it.
   */
  touch: boolean;
  today: string;
  /** Called with any date; the week containing it is shown. */
  onSelectDate: (isoDate: string) => void;
  onOpenAbout: () => void;
  /**
   * Called before the menu opens another screen, so a drawer can close itself
   * first instead of being left open underneath it.
   */
  onLeave?: () => void;
}

/**
 * The app's menu: where the week is, and every setting that is one choice.
 *
 * One component, drawn in two places. On a desktop it is the sidebar beside
 * the week (`DesktopSidebar`); on a phone, or a browser window too narrow for
 * a sidebar, it is a drawer the menu button slides in over the week
 * (`MenuDrawer`). Both are the same list in the same order, so the web app and
 * the phone app have one menu rather than two that drift apart.
 *
 * The same rule the app keeps everywhere holds here: a single choice applies
 * the moment it is made — switching the layout or hiding Saturday redraws the
 * week — and a setting that is several fields at once opens a screen of its
 * own (the timetable, its academic day, the archive).
 *
 * The layout is a month to jump through, then one card per subject — the
 * timetable, how it is drawn, the app, reminders — each with its title inside
 * it, and every control in the same shape: its label above it. About, which
 * also holds deleting everything, is a quiet link at the foot.
 */
export function AppMenu({ width, touch, today, onSelectDate, onOpenAbout, onLeave }: AppMenuProps) {
  const { colors, spacing, typography, borderWidth } = useTheme();
  const { t, format } = useI18n();
  const {
    state,
    persistence,
    setVisibleWeekdays,
    setGridOrientation,
    setAppearancePreference,
    setLanguagePreference,
    setDefaultReminder,
  } = useAppState();
  const reminderStatus = useReminderStatus();
  const options = useSettingOptions();

  // The month being looked at here, independently of the week on the grid:
  // browsing ahead to check a date should not move the timetable.
  const [month, setMonth] = useState(today);
  const [picked, setPicked] = useState(today);

  function pick(date: string) {
    setPicked(date);
    onSelectDate(date);
  }

  function go(href: Href) {
    onLeave?.();
    router.push(href);
  }

  const timetable = state.timetable;

  return (
    <View style={{ gap: spacing.md }}>
      {/* Every control here writes the moment it is touched, so if storage is
          refusing writes, none of them are being kept — said once, at the top,
          rather than beside whichever control happened to fail. */}
      {persistence.lastWriteOk === false ? (
        <Text
          style={[
            typography.caption,
            {
              color: colors.danger,
              backgroundColor: colors.dangerSurface,
              borderColor: colors.danger,
              borderWidth: borderWidth.thin,
              borderRadius: 8,
              padding: spacing.sm,
            },
          ]}
        >
          {t("errors.storageWriteFailed")}
        </Text>
      ) : null}

      {/* ---------------------------------------------------------- month */}
      <View>
        <View style={[styles.monthHeader, { marginBottom: spacing.xs }]}>
          <Text style={[typography.label, styles.monthTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {format.monthYear(month)}
          </Text>
          <IconButton
            glyph="‹"
            label={t("menu.previousMonth")}
            size={touch ? 44 : 30}
            onPress={() => setMonth(addMonthsIso(month, -1))}
          />
          <IconButton
            glyph="›"
            label={t("menu.nextMonth")}
            size={touch ? 44 : 30}
            onPress={() => setMonth(addMonthsIso(month, 1))}
          />
        </View>
        <CalendarMonth compact={!touch} month={month} width={width} value={picked} today={today} onSelect={pick} />
      </View>

      {/* ------------------------------------------------------ timetable */}
      <Card title={t("settings.sectionTimetable")}>
        <HoverRow onPress={() => go(timetable ? "/timetables/current" : "/timetables")}>
          <View style={styles.flex}>
            <Text style={[typography.subtitle, { color: colors.textPrimary, fontWeight: "600" }]} numberOfLines={1}>
              {timetable?.name ?? t("timetables.noCurrent")}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={2}>
              {timetable
                ? timetableSummary(t, format, shapeOfActive(state.settings.visibleWeekdays, state.timeSlots))
                : t("timetables.noCurrentHint")}
            </Text>
          </View>
          <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
        </HoverRow>
        <View style={[styles.rule, { backgroundColor: colors.divider }]} />
        <HoverRow onPress={() => go("/timetables")}>
          <Text style={[typography.label, styles.flex, { color: colors.accentStrong }]}>{t("menu.allTimetables")}</Text>
          <Text style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
        </HoverRow>
      </Card>

      {/* ----------------------------------------------------------- view */}
      <Card title={t("menu.sectionView")}>
        {timetable ? (
          <Control label={t("timetables.days")}>
            <WeekdayChips
              touch={touch}
              value={state.settings.visibleWeekdays}
              onChange={(visibleWeekdays) => setVisibleWeekdays({ visibleWeekdays })}
            />
          </Control>
        ) : null}
        <Control label={t("settings.layout")}>
          <SegmentedControl
            label={t("settings.layout")}
            value={state.settings.gridOrientation}
            options={options.layout}
            onChange={(gridOrientation) => setGridOrientation({ gridOrientation })}
          />
        </Control>
      </Card>

      {/* -------------------------------------------------------- general */}
      <Card title={t("settings.sectionGeneral")}>
        <Control label={t("settings.appearance")}>
          <SegmentedControl
            label={t("settings.appearance")}
            value={state.settings.appearancePreference}
            options={options.appearance}
            onChange={(appearancePreference) => setAppearancePreference({ appearancePreference })}
          />
        </Control>
        {/* Four languages do not fit across, so this one opens a short list. */}
        <ChoiceRowField
          appearance="select"
          label={t("settings.language")}
          value={state.settings.languagePreference}
          options={options.language}
          onChange={(languagePreference) => setLanguagePreference({ languagePreference })}
          sheetTitle={t("settings.chooseLanguage")}
        />
      </Card>

      {/* ------------------------------------------------------ reminders */}
      <Card title={t("reminders.title")}>
        <ReminderField
          appearance="select"
          label={t("reminders.defaultForNewClasses")}
          value={state.settings.defaultReminderMinutes}
          onChange={(reminderMinutes) => setDefaultReminder({ reminderMinutes })}
          helperText={t(reminderHelperKey(reminderStatus.permission))}
        />
      </Card>

      {/* ---------------------------------------------------------- about */}
      <View style={styles.footer}>
        <FooterLink label={t("menu.about")} onPress={onOpenAbout} />
        {/* Development tools only: `__DEV__` is compiled out of a release. */}
        {__DEV__ ? <FooterLink label={t("settings.developer")} onPress={() => go("/developer")} /> : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ parts */

/** One subject of the menu: a panel with its title inside it. */
function Card({ title, children }: { title: string; children: ReactNode }) {
  const { colors, radii, typography, borderWidth, spacing } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radii.lg * 1.2,
        borderWidth: borderWidth.thin,
        borderColor: colors.divider,
        padding: MENU_CARD_PADDING,
        gap: spacing.md,
      }}
    >
      <Text accessibilityRole="header" style={[typography.caption, styles.cardTitle, { color: colors.textMuted }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A control with its label above it — the one shape every setting here has. */
function Control({ label, children }: { label: string; children: ReactNode }) {
  const { colors, typography } = useTheme();
  return (
    <View>
      <Text style={[typography.caption, { color: colors.textSecondary, marginBottom: 6 }]}>{label}</Text>
      {children}
    </View>
  );
}

/** A full-width row that answers the pointer: a hover wash, as desktop lists do. */
function HoverRow({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  const { colors, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        {
          borderRadius: radii.md,
          backgroundColor: pressed || hovered ? colors.surfaceMuted : "transparent",
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

function FooterLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, typography } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      hitSlop={8}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.footerLink,
        { opacity: pressed ? 0.6 : hovered ? 0.85 : 1 },
      ]}
    >
      {({ hovered }: { hovered?: boolean }) => (
        <Text
          style={[
            typography.caption,
            { color: colors.textSecondary, textDecorationLine: hovered ? "underline" : "none" },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function IconButton({
  glyph,
  label,
  size,
  onPress,
}: {
  glyph: string;
  label: string;
  size: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.iconButton,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: pressed || hovered ? colors.surfaceMuted : "transparent",
        },
      ]}
    >
      <Text style={[styles.glyph, { color: colors.textSecondary }]}>{glyph}</Text>
    </Pressable>
  );
}

/**
 * The seven days as toggles. Hiding a day is presentation only — its classes
 * stay, and are still reminded about and exported — and the last shown day
 * cannot be hidden, which the store refuses anyway.
 */
function WeekdayChips({
  value,
  onChange,
  touch,
}: {
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  touch: boolean;
}) {
  const { colors, typography, borderWidth } = useTheme();
  const { format } = useI18n();
  const height = touch ? 36 : 30;

  function toggle(day: Weekday) {
    const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day];
    if (next.length === 0) return;
    onChange(ALL_WEEKDAYS_MONDAY_FIRST.filter((d) => next.includes(d)));
  }

  return (
    <View style={styles.chips}>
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
              style={[
                typography.caption,
                { color: on ? colors.accentStrong : colors.textSecondary, fontWeight: on ? "600" : "400" },
              ]}
            >
              {format.weekdayNarrow(day)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  monthTitle: {
    flex: 1,
    paddingLeft: 4,
    fontWeight: "600",
  },
  cardTitle: {
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginHorizontal: -8,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginVertical: -6,
  },
  chevron: {
    fontSize: 20,
    marginLeft: 8,
  },
  iconButton: {
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: {
    fontSize: 18,
    lineHeight: 20,
  },
  chips: {
    flexDirection: "row",
    gap: 4,
  },
  chip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  footerLink: {
    paddingVertical: 4,
  },
});

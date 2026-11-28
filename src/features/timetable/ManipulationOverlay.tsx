import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { DAY_HEADER_HEIGHT, TIME_GUTTER_WIDTH, topInsetFor } from "@/features/timetable/geometry";
import { GridBlock, SelectionOutline } from "@/features/timetable/GridBlock";
import type { Interaction } from "@/features/timetable/interaction";
import { useI18n } from "@/i18n/I18nProvider";
import { getClassColors } from "@/theme/classColors";
import { useTheme } from "@/theme/useTheme";
import type { TimeSlot } from "@/types/models";

const BUBBLE_HEIGHT = 22;
const BUBBLE_GAP = 6;

export interface ManipulationSubject {
  occurrenceId: string | null;
  name?: string;
  room?: string;
  appearanceId?: string;
}

interface ManipulationOverlayProps {
  interaction: Interaction;
  subject: ManipulationSubject | null;
  timeSlots: TimeSlot[];
  /** Live day-column width, so the dragged block keeps the grid's proportions. */
  columnWidth: SharedValue<number>;
  /** How far the week is shifted sideways inside its page. */
  offsetX: SharedValue<number>;
  /** Height of the scrolled body — the same one the grid centres itself in. */
  bodyHeight: number;
  slotHeight: SharedValue<number>;
  scrollY: SharedValue<number>;
  dayIndex: SharedValue<number>;
  startIndex: SharedValue<number>;
  span: SharedValue<number>;
  /** 1 when the range grew downwards, so the label goes the other way. */
  labelBelow: SharedValue<number>;
}

/**
 * What the finger is currently shaping: the range being drawn out, the
 * class being resized, or the class being moved. Drawn above the grid so
 * nothing underneath reflows, and positioned from shared values so it
 * tracks the finger on the UI thread — only the time-range text crosses to
 * JavaScript, and only when the snapped range actually changes.
 */
export function ManipulationOverlay({
  interaction,
  subject,
  timeSlots,
  columnWidth,
  offsetX,
  bodyHeight,
  slotHeight,
  scrollY,
  dayIndex,
  startIndex,
  span,
  labelBelow,
}: ManipulationOverlayProps) {
  const { colors, radii, typography } = useTheme();
  const { t } = useI18n();

  // The layer carries the column and both scroll axes, so the block inside
  // it only has to know its row — exactly as a block on a page does.
  // Nothing is being pinched while something is being dragged, so the settled
  // period height is the live one and the inset can be read straight from it.
  const containerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dayIndex.get() * columnWidth.get() - offsetX.get() },
      { translateY: topInsetFor(slotHeight.get(), timeSlots.length, bodyHeight) - scrollY.get() },
    ],
  }));

  // Above the range while it grows downwards, below it while it grows
  // upwards — so the label never ends up under the finger.
  const labelStyle = useAnimatedStyle(() => {
    const height = slotHeight.get();
    const top = startIndex.get() * height;
    const bottom = (startIndex.get() + span.get()) * height;
    return {
      transform: [{ translateY: labelBelow.get() === 1 ? bottom + BUBBLE_GAP : top - BUBBLE_HEIGHT - BUBBLE_GAP }],
    };
  });

  const kind = interaction.kind;
  const isLive = kind === "creatingRange" || kind === "resizingStart" || kind === "resizingEnd" || kind === "movingEvent";
  if (!isLive) return null;

  const valid = "valid" in interaction ? interaction.valid : true;
  const overlaps = valid && "overlaps" in interaction && interaction.overlaps;
  // While it can still land, the class is ringed in its own colour; the
  // moment it cannot, everything about the range turns destructive — stroke,
  // label ground and label text together, so it reads as refused rather than
  // as one more colour on a colourful grid.
  //
  // Landing on top of another class is not a refusal. It keeps its own
  // colour and the label says "overlaps": the drop is allowed, and the screen
  // asks before anything is saved.
  const appearance = subject?.appearanceId ? getClassColors(subject.appearanceId) : null;
  const stroke = valid ? (appearance?.outline ?? colors.accent) : colors.danger;
  const first = timeSlots[Math.max(0, Math.min(timeSlots.length - 1, interaction.startIndex))];
  const last = timeSlots[Math.max(0, Math.min(timeSlots.length - 1, interaction.startIndex + interaction.span - 1))];

  return (
    <View style={[styles.viewport, styles.noPointer]}>
      <Animated.View style={[styles.layer, containerStyle]}>
        {kind === "creatingRange" ? (
          <GridBlock
            startIndex={0}
            startShared={startIndex}
            span={interaction.span}
            spanShared={span}
            dayIndex={0}
            columnWidth={columnWidth}
            slotHeight={slotHeight}
            variant="provisional"
          />
        ) : (
          <GridBlock
            startIndex={0}
            startShared={startIndex}
            span={interaction.span}
            spanShared={span}
            dayIndex={0}
            columnWidth={columnWidth}
            slotHeight={slotHeight}
            appearanceId={subject?.appearanceId}
            name={subject?.name}
            room={subject?.room}
            variant="dragging"
          />
        )}

        <SelectionOutline
          startIndex={0}
          startShared={startIndex}
          span={interaction.span}
          spanShared={span}
          dayIndex={0}
          columnWidth={columnWidth}
          slotHeight={slotHeight}
          color={stroke}
          withHandles={kind !== "creatingRange"}
        />

        <Animated.View
          style={[
            styles.label,
            {
              left: TIME_GUTTER_WIDTH + 4,
              height: BUBBLE_HEIGHT,
              backgroundColor: valid ? colors.surfaceMuted : colors.dangerSurface,
              borderRadius: radii.sm,
              borderColor: stroke,
            },
            labelStyle,
          ]}
        >
          <Text
            style={[typography.gridSecondary, { color: valid ? colors.textPrimary : colors.danger }]}
            numberOfLines={1}
          >
            {first.startTime}–{last.endTime}
            {!valid ? ` · ${t("timetable.rangeUnavailable")}` : overlaps ? ` · ${t("timetable.rangeOverlaps")}` : ""}
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** Drawn only: touches pass straight through to what is underneath. */
  noPointer: {
    pointerEvents: "none",
  },
  viewport: {
    position: "absolute",
    left: 0,
    right: 0,
    top: DAY_HEADER_HEIGHT,
    bottom: 0,
    overflow: "hidden",
  },
  layer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
  },
  label: {
    position: "absolute",
    top: 0,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: 6,
    borderWidth: 1,
    zIndex: 4,
  },
});

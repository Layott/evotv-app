import * as React from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

/**
 * The one live indicator dot: a flat scale and opacity beat, no ring or glow,
 * still when the phone asks for reduced motion. Styled through `style` only,
 * since NativeWind ignores `className` on `Animated.View`.
 */
export function LiveDot({
  size = 6,
  color = "#ef4444",
  style,
}: {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const beat = useSharedValue(0);

  React.useEffect(() => {
    if (still) return;
    beat.value = withRepeat(
      withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(beat);
      beat.value = 0;
    };
  }, [still, beat]);

  const animated = useAnimatedStyle(() => ({
    opacity: 1 - 0.6 * beat.value,
    transform: [{ scale: 1 - 0.25 * beat.value }],
  }));

  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        style,
        animated,
      ]}
    />
  );
}

/** The small "LIVE" chip used on cards and heroes. */
export function LiveBadge({ label = "LIVE" }: { label?: string }) {
  return (
    <View
      className="flex-row items-center gap-1 rounded-md px-2 py-0.5"
      style={{ backgroundColor: "rgba(239,68,68,0.25)" }}
    >
      <LiveDot />
      <Text style={{ fontSize: 10, fontWeight: "600", letterSpacing: 1, color: "#fca5a5" }}>
        {label}
      </Text>
    </View>
  );
}

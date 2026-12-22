import * as React from "react";
import { Text, View } from "react-native";

import { MARK_SPOTS, nextMarkDelayMs, nextMarkSpot } from "@/lib/playback-model";

/**
 * The account code over the picture, moving so it cannot be covered or cropped once and for all. Flat faint text on a
 * faint flat backing, so it reads on a bright frame too. No shadow. It never takes a touch from the player underneath.
 */
export function ViewerMark({ code }: { code: string }) {
  const [spot, setSpot] = React.useState(0);

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const move = () => {
      timer = setTimeout(() => {
        setSpot((s) => nextMarkSpot(s, Math.random()));
        move();
      }, nextMarkDelayMs(Math.random()));
    };
    move();
    return () => clearTimeout(timer);
  }, []);

  const at = MARK_SPOTS[spot]!;
  return (
    <View pointerEvents="none" className="absolute inset-0" importantForAccessibility="no-hide-descendants">
      <Text
        style={{
          position: "absolute",
          top: `${at.top}%`,
          left: `${at.left}%`,
          paddingHorizontal: 4,
          borderRadius: 4,
          backgroundColor: "rgba(0,0,0,0.25)",
          color: "rgba(255,255,255,0.6)",
          fontSize: 11,
        }}
      >
        {code}
      </Text>
    </View>
  );
}

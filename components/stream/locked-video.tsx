import { Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";

import { Button } from "@/components/ui/button";

/**
 * What stands where the player would, when the API withheld the video. The
 * reason is the server's; this only puts it in words and offers the way in.
 */
export function LockedVideo({
  poster,
  requiresAuth,
  requiresPremium,
  comingSoon,
}: {
  poster?: string;
  requiresAuth?: boolean;
  requiresPremium?: boolean;
  comingSoon?: boolean;
}) {
  const router = useRouter();
  const message = comingSoon
    ? "Not out yet"
    : requiresAuth
    ? "Sign in to watch"
    : requiresPremium
      ? "This one needs Premium"
      : "No video here yet";

  return (
    <View className="h-full w-full items-center justify-center bg-black">
      {poster ? (
        <Image source={poster} contentFit="cover" style={{ position: "absolute", width: "100%", height: "100%", opacity: 0.3 }} />
      ) : null}
      <Text className="px-6 text-center text-base font-bold text-white">{message}</Text>
      {requiresAuth || requiresPremium ? (
        <Button
          onPress={() => router.push((requiresAuth ? "/login" : "/upgrade") as never)}
          className="mt-3 h-11 px-6"
        >
          {requiresAuth ? "Sign in" : "See Premium"}
        </Button>
      ) : null}
    </View>
  );
}

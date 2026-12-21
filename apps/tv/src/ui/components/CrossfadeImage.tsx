import { useCallback, useRef, useState } from "react";
import { Image, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { duration, EASE_OUT } from "../../theme/motion";

/**
 * Fills its parent with `uri`, crossfading whenever it changes (a new channel
 * is picked) and fading in once loaded instead of popping. The old picture
 * stays underneath until the new one has loaded, so a slow network never
 * flashes an empty frame. Anything the parent draws below shows through while
 * nothing has loaded or when the image fails.
 */
export function CrossfadeImage({ uri }: { uri: string }) {
  const [settled, setSettled] = useState<string | null>(null);
  const latest = useRef(uri);
  latest.current = uri;
  // A late callback from a channel that was skipped past must not win.
  const settle = useCallback((done: string) => {
    if (done === latest.current) setSettled(done);
  }, []);
  const [failed, setFailed] = useState<string | null>(null);

  return (
    <>
      {settled && settled !== failed ? (
        <Image source={{ uri: settled }} style={styles.fill} resizeMode="cover" />
      ) : null}
      {uri !== settled ? (
        <IncomingLayer
          key={uri}
          uri={uri}
          onSettled={settle}
          onFailed={(bad) => {
            setFailed(bad);
            settle(bad);
          }}
        />
      ) : null}
    </>
  );
}

function IncomingLayer({
  uri,
  onSettled,
  onFailed,
}: {
  uri: string;
  onSettled: (uri: string) => void;
  onFailed: (uri: string) => void;
}) {
  // Keyed by uri, so every new picture starts fully transparent.
  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.Image
      source={{ uri }}
      style={[styles.fill, fade]}
      resizeMode="cover"
      onLoad={() => {
        opacity.set(
          withTiming(
            1,
            { duration: duration.screen, easing: EASE_OUT },
            (finished) => {
              if (finished) scheduleOnRN(onSettled, uri);
            },
          ),
        );
      }}
      onError={() => onFailed(uri)}
    />
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
});

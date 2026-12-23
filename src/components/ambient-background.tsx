import { BlurTargetView } from 'expo-blur';
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';

type AmbientBackgroundProps = {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
};

const spots = [
  { size: 390, position: { right: -246, top: -138 }, color: 'rgba(34,197,94,.39)', cycle: 11000, phase: 2000 },
  { size: 300, position: { right: -165, top: 320 }, color: 'rgba(163,230,53,.23)', cycle: 14000, phase: 6000 },
  { size: 370, position: { left: -228, bottom: -186 }, color: 'rgba(34,197,94,.28)', cycle: 13000, phase: 9000 },
  { size: 290, position: { right: -196, top: -112 }, color: 'rgba(108,245,78,.13)', cycle: 12000, phase: 3000 },
] satisfies { size: number; position: ViewStyle; color: string; cycle: number; phase: number }[];

function AmbientSpot({ spot, reduceMotion }: { spot: (typeof spots)[number]; reduceMotion: boolean }) {
  const [phase] = useState(() => new Animated.Value(spot.phase / spot.cycle));

  useEffect(() => {
    if (reduceMotion) return;
    phase.setValue(spot.phase / spot.cycle);
    const timing = (toValue: number, duration: number) => Animated.timing(phase, {
      toValue, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    });
    const animation = Animated.sequence([
      timing(1, spot.cycle - spot.phase),
      Animated.loop(Animated.sequence([timing(0, 0), timing(1, spot.cycle)]), { iterations: -1, resetBeforeIteration: false }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [phase, reduceMotion, spot]);

  const pulse = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0], easing: Easing.inOut(Easing.ease) });
  return (
    <Animated.View style={{
      ...spot.position,
      position: 'absolute',
      width: spot.size,
      height: spot.size,
      borderRadius: spot.size / 2,
      backgroundColor: spot.color,
      opacity: reduceMotion ? 0.62 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0.96] }),
      transform: [{ scale: reduceMotion ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.045] }) }],
    }} />
  );
}

export function AmbientBackground({ blurTarget }: AmbientBackgroundProps) {
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  const artwork = spots.map((spot) => <AmbientSpot key={spot.size} spot={spot} reduceMotion={reduceMotion} />);
  return (
    <View pointerEvents="none" style={styles.base}>
      {blurTarget ? <BlurTargetView ref={blurTarget} style={styles.base}>{artwork}</BlurTargetView> : artwork}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { ...StyleSheet.absoluteFill, backgroundColor: '#050706', overflow: 'hidden' },
});

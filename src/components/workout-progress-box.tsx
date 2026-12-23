import { LinearGradient } from 'expo-linear-gradient';
import { useId, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import Animated, { useAnimatedProps, withTiming, Easing } from 'react-native-reanimated';

export type ExerciseProgressState = 'done' | 'partial' | 'todo';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ARC_LENGTH = 54 * Math.PI * 1.5;
const ARC = 'M21.816 98.184 A54 54 0 1 1 98.184 98.184';
const ticks = Array.from({ length: 31 }, (_, index) => (
  <Path
    key={index}
    transform={`rotate(${-135 + index * 9} 60 60)`}
    d={index % 5 ? 'M60 15v3' : 'M60 15v6'}
    stroke={index % 5 ? '#47534A' : '#B1CE95'}
    strokeWidth={1.5}
  />
));

function Panel({ children, timer = false }: PropsWithChildren<{ timer?: boolean }>) {
  return (
    <LinearGradient
      colors={['#536C26', '#292F29', '#171D17', '#33461E']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.panel, timer && styles.timerPanel]}>
      <LinearGradient
        colors={timer ? ['#111611', '#070A07', '#0D2A15'] : ['#141714', '#080A08']}
        style={[styles.surface, timer && styles.timerSurface]}>
        {children}
      </LinearGradient>
    </LinearGradient>
  );
}

function RestDial({ seconds, total }: { seconds: number; total: number }) {
  const gradient = 'rest' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const resting = seconds > 0;
  const fraction = resting ? Math.min(1, seconds / Math.max(1, total)) : 0;
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: withTiming(ARC_LENGTH * (1 - fraction), {
      duration: resting ? 450 : 0,
      easing: Easing.linear,
    }),
  }));
  return (
    <View style={styles.dial} accessible accessibilityLabel={resting ? `Przerwa, zostało ${formatSeconds(seconds)}` : 'Gotowy do serii'}>
      <Svg width="100%" height="100%" viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGradient id={gradient} x1="0%" y1="0%" x2="95%" y2="75%">
            <Stop offset="0%" stopColor="#2ACF69" />
            <Stop offset="100%" stopColor="#B9F43B" />
          </SvgGradient>
        </Defs>
        <Path d={ARC} fill="none" stroke="#253125" strokeWidth={8} strokeLinecap="round" />
        <AnimatedPath d={ARC} fill="none" stroke={resting ? `url(#${gradient})` : 'none'} strokeWidth={8}
          strokeLinecap="round" strokeDasharray={[ARC_LENGTH, ARC_LENGTH]} animatedProps={animatedProps} />
        {ticks}
        <Circle cx={60} cy={105} r={6} stroke="#86A78A" strokeWidth={1.4} fill="none" />
        <Path d="M58 96h4M60 96v3M60 102v3l2 1" stroke="#86A78A" strokeWidth={1.4} strokeLinecap="round" />
      </Svg>
      <Text maxFontSizeMultiplier={1.1} style={styles.dialLabel}>{resting ? 'PRZERWA' : 'DO SERII'}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.dialTime, !resting && styles.ready]}>
        {resting ? formatSeconds(seconds) : 'Gotowy'}
      </Text>
    </View>
  );
}
function formatSeconds(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function SkipGlyph() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      <Path d="M5 5.5v13c0 .8.9 1.3 1.6.8l9-6.5c.6-.4.6-1.2 0-1.6l-9-6.5C5.9 4.2 5 4.7 5 5.5z" fill="#06210D" />
      <Path d="M17 6.2c0-.7.6-1.2 1.3-1.2s1.3.5 1.3 1.2v11.6c0 .7-.6 1.2-1.3 1.2s-1.3-.5-1.3-1.2z" fill="#06210D" />
    </Svg>
  );
}

function PlayGlyph() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      <Path d="M7.5 4.8v14.4c0 .8.9 1.3 1.6.9l11.4-7.2c.6-.4.6-1.4 0-1.8L9.1 3.9c-.7-.4-1.6.1-1.6.9z" fill="#06210D" />
    </Svg>
  );
}

export function WorkoutProgressBox({
  exerciseStates,
  elapsedLabel,
  restRemainingSeconds,
  restTotalSeconds,
  onPrimaryPress,
  onAddRest,
  onLayout,
}: {
  exerciseStates: ExerciseProgressState[];
  elapsedLabel: string;
  restRemainingSeconds: number;
  restTotalSeconds: number;
  onPrimaryPress: () => void;
  onAddRest: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const total = exerciseStates.length;
  const done = exerciseStates.filter((state) => state === 'done').length;
  const resting = restRemainingSeconds > 0;
  const compact = useWindowDimensions().width < 380;
  const current = exerciseStates.includes('partial')
    ? exerciseStates.indexOf('partial')
    : exerciseStates.indexOf('todo');
  const columns = compact ? 6 : 8;

  return (
    <View style={styles.layout} onLayout={onLayout}>
      <Panel timer>
        <RestDial seconds={restRemainingSeconds} total={restTotalSeconds} />
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dodaj 15 sekund przerwy"
            onPress={onAddRest}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.addText}>+15 s</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={resting ? 'Pomiń przerwę' : 'Rozpocznij serię i 90-sekundową przerwę'}
            onPress={onPrimaryPress}
            style={({ pressed }) => [styles.goButton, pressed && styles.pressed]}>
            <LinearGradient colors={['#29CA5C', '#ACEB34']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }} style={styles.goFill}>
              {!compact && (resting ? <SkipGlyph /> : <PlayGlyph />)}
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.goLabel}>{resting ? 'Pomiń' : 'Seria'}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </Panel>
      <View style={styles.side}>
        <Panel>
          <View accessible accessibilityLabel={`Zrobione ćwiczenia: ${done} z ${total}`} style={styles.info}>
            <View style={styles.heading}>
              <Text style={styles.caption}>Ćwiczenia</Text>
              <Text style={styles.count}>{done}<Text style={styles.total}> / {total}</Text></Text>
            </View>
            {total > 0 && (
              <View style={styles.tiles}>
                {exerciseStates.map((state, index) => (
                  <View key={index} style={{ width: `${100 / Math.min(columns, total)}%`, padding: 1.5 }}>
                    <View style={[styles.tile, state === 'done' && styles.done, (state === 'partial' || index === current) && styles.current]}>
                      {state === 'done' ? (
                        <Svg width={12} height={12} viewBox="0 0 16 16">
                          <Path d="M2 8l4 4 8-9" stroke="#ACED40" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </Svg>
                      ) : index === current || state === 'partial' ? (
                        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.tileText}>{index + 1}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </Panel>
        <Panel>
          <View style={styles.clock}>
            <Svg width={15} height={15} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={9} fill="none" stroke="#57E99C" strokeWidth={2} />
              <Path d="M12 6v6l4 2" fill="none" stroke="#57E99C" strokeWidth={2} strokeLinecap="round" />
            </Svg>
            <Text style={styles.caption}>Czas treningu</Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.elapsedValue, elapsedLabel.length > 5 && styles.longTime]}>{elapsedLabel}</Text>
        </Panel>
      </View>
    </View>
  );
}
const MINI_RING = 44;
const MINI_STROKE = 4;
const MINI_RADIUS = (MINI_RING - MINI_STROKE) / 2;
const MINI_LENGTH = 2 * Math.PI * MINI_RADIUS;

/** Floating rest bar shown at the bottom while the big progress box is scrolled out of view. */
export function WorkoutRestBar({
  doneCount,
  totalCount,
  restRemainingSeconds,
  restTotalSeconds,
  onPrimaryPress,
  onAddRest,
  style,
}: {
  doneCount: number;
  totalCount: number;
  restRemainingSeconds: number;
  restTotalSeconds: number;
  onPrimaryPress: () => void;
  onAddRest: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const resting = restRemainingSeconds > 0;
  const restShare = resting && restTotalSeconds > 0 ? Math.min(1, restRemainingSeconds / restTotalSeconds) : 1;

  return (
    <View style={[miniStyles.bar, style]}>
      <LinearGradient colors={['#121412', '#060706']} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View
        style={miniStyles.ring}
        accessible
        accessibilityLabel={resting ? `Przerwa, zostało ${formatSeconds(restRemainingSeconds)}` : 'Przerwa zakończona, gotowy do serii'}>
        <Svg width={MINI_RING} height={MINI_RING} style={StyleSheet.absoluteFill}>
          <Circle cx={MINI_RING / 2} cy={MINI_RING / 2} r={MINI_RADIUS} stroke="rgba(255,255,255,0.09)" strokeWidth={MINI_STROKE} fill="none" />
          <Circle
            cx={MINI_RING / 2}
            cy={MINI_RING / 2}
            r={MINI_RADIUS}
            stroke="#A3E635"
            strokeWidth={MINI_STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${MINI_LENGTH * restShare} ${MINI_LENGTH}`}
            transform={`rotate(-90 ${MINI_RING / 2} ${MINI_RING / 2})`}
          />
        </Svg>
        <Text numberOfLines={1} style={[miniStyles.ringValue, !resting && miniStyles.ringCheck]}>
          {resting ? formatSeconds(restRemainingSeconds) : '✓'}
        </Text>
      </View>
      <View style={miniStyles.copy}>
        <Text numberOfLines={1} style={styles.label}>{resting ? 'PRZERWA' : 'GOTOWY'}</Text>
        <Text numberOfLines={1} style={miniStyles.sub}>{doneCount}/{totalCount} ćwiczeń</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dodaj 15 sekund przerwy"
        onPress={onAddRest}
        style={({ pressed }) => [miniStyles.add, pressed && styles.pressed]}>
        <Text style={styles.addText}>+15 s</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resting ? 'Pomiń przerwę' : 'Rozpocznij serię i 90-sekundową przerwę'}
        onPress={onPrimaryPress}
        style={({ pressed }) => [styles.primaryPressable, pressed && styles.pressed]}>
        <LinearGradient colors={['#22C55E', '#A3E635']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={miniStyles.primary}>
          {resting ? <SkipGlyph /> : <PlayGlyph />}
          <Text style={styles.primaryText}>{resting ? 'POMIŃ' : 'SERIA'}</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const miniStyles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    borderColor: 'rgba(163,230,53,0.28)',
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    overflow: 'hidden',
    paddingLeft: 10,
    paddingRight: 9,
    paddingVertical: 9,
  },
  ring: {
    alignItems: 'center',
    height: MINI_RING,
    justifyContent: 'center',
    width: MINI_RING,
  },
  ringValue: {
    color: '#F5F7F6',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
  },
  ringCheck: {
    color: '#A3E635',
    fontSize: 16,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  sub: {
    color: '#7F8983',
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 3,
  },
  add: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    minWidth: 56,
    paddingHorizontal: 10,
  },
  primary: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});

const styles = StyleSheet.create({
  layout: { flexDirection: 'row', gap: 9 },
  panel: { padding: 1, borderRadius: 22, flexGrow: 1 },
  timerPanel: { flexBasis: 0, flexGrow: 1.18, minWidth: 0 },
  surface: { flexGrow: 1, justifyContent: 'center', gap: 10, padding: 12, borderRadius: 21 },
  timerSurface: { paddingHorizontal: 9, paddingTop: 10, paddingBottom: 16, gap: 2 },
  dial: { width: '100%', maxWidth: 151, aspectRatio: 1, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  dialLabel: { color: '#B1EE45', fontSize: 10, fontWeight: '900', letterSpacing: 1.15 },
  dialTime: { color: '#F5F8F2', fontWeight: '900', fontSize: 37, letterSpacing: -1, fontVariant: ['tabular-nums'], textAlign: 'center', width: '72%' },
  ready: { fontSize: 22, color: '#AFF148', lineHeight: 40 },
  controls: { flexDirection: 'row', gap: 6 },
  addButton: {
    flex: 1, alignItems: 'center', justifyContent: 'center', height: 44,
    backgroundColor: '#151B15', borderColor: '#334032', borderWidth: 1, borderRadius: 15,
  },
  goButton: { flex: 1.55, borderRadius: 15, backgroundColor: '#27772D', paddingBottom: 3 },
  goFill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 44, borderRadius: 15 },
  goLabel: { color: '#071708', fontSize: 14, fontWeight: '900' },
  side: { flex: 1, minWidth: 0, gap: 9 },
  info: { gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 4 },
  caption: { color: '#BBC6BD', fontWeight: '600', fontSize: 12, flexShrink: 1 },
  count: { fontSize: 22, fontWeight: '900', color: '#F5F8F2' },
  total: { fontSize: 14, fontWeight: '700', color: '#8F9B90' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -1.5 },
  tile: { height: 25, borderRadius: 6, backgroundColor: '#1C241D', alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: '#27421E' },
  current: { backgroundColor: '#182415', borderColor: '#8CCF32', borderWidth: 1 },
  tileText: { color: '#BBF54E', fontSize: 11, fontWeight: '800' },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  longTime: { fontSize: 23 },
  elapsedValue: { color: '#F5F8F2', fontSize: 31, fontWeight: '900', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  label: {
    color: '#8A948C',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  addText: {
    color: '#D9F99D',
    fontSize: 13,
    fontWeight: '900',
  },
  primaryPressable: {
    borderRadius: 999,
  },
  primaryText: {
    color: '#06210D',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});

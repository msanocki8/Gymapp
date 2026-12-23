import { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { GymFlame } from '@/components/gym-flame';
import { ObsidianCard } from '@/components/obsidian-card';
import { progress, type Macros } from '@/lib/nutrition';

const radius = 77;
const circumference = 2 * Math.PI * radius;
const ticks = Array.from({ length: 60 }, (_, index) => index);
const macros = [
  { key: 'protein', label: 'Białko', color: '#B2EE37' },
  { key: 'carbs', label: 'Węgle', color: '#46DC80' },
  { key: 'fat', label: 'Tłuszcze', color: '#7FC752' },
] as const;

export function formatKcal(value: number) {
  return Math.round(value).toLocaleString('pl-PL').replace(/[\u00a0\u202f]/g, ' ');
}

function CalorieDial({ share }: { share: number }) {
  const gradient = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={styles.dial} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0" stopColor="#BEF449" />
            <Stop offset="1" stopColor="#25CE70" />
          </LinearGradient>
        </Defs>
        {ticks.map((index) => (
          <Line key={index} x1={100} y1={3} x2={100} y2={index % 5 === 0 ? 13 : 8}
            stroke={index / ticks.length < share ? '#A8EC44' : index % 5 === 0 ? '#75866E' : '#3D4E3D'}
            strokeWidth={index % 5 === 0 ? 2.4 : 1.5} rotation={index * 6} origin="100, 100" />
        ))}
        <Circle cx={100} cy={100} r={radius} fill="#111E12" stroke="#29382B" strokeWidth={13} />
        {share > 0 && (
          <Circle cx={100} cy={100} r={radius} fill="none" stroke={`url(#${gradient})`} strokeWidth={13}
            strokeLinecap="round" strokeDasharray={share < 1 ? [share * circumference, circumference] : undefined}
            rotation={-90} origin="100, 100" />
        )}
        <Circle cx={100} cy={100 - radius} r={3.5} fill="#D1FC81" />
      </Svg>
      <GymFlame size={60} dumbbell />
    </View>
  );
}

export function DietSummaryCard({ eaten, targets }: { eaten: Macros; targets: Macros }) {
  const left = targets.kcal - eaten.kcal;
  const glowId = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <ObsidianCard radius={24} contentStyle={styles.card}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id={glowId} cx="82%" cy="24%" rx="62%" ry="77%">
            <Stop offset="0" stopColor="#275532" stopOpacity={0.44} />
            <Stop offset="1" stopColor="#275532" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${glowId})`} />
      </Svg>
      <View style={styles.top}>
        <View style={styles.readout}>
          <Text style={styles.eyebrow}>{left < 0 ? 'PONAD CEL' : 'POZOSTAŁO'}</Text>
          <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62}>
            {formatKcal(Math.abs(left))} <Text style={styles.unit}>kcal</Text>
          </Text>
          <View style={styles.stat}><Text style={styles.label}>Zjedzone</Text><Text style={styles.statValue}>{formatKcal(eaten.kcal)} kcal</Text></View>
          <View style={styles.stat}><Text style={styles.label}>Cel</Text><Text style={styles.statValue}>{formatKcal(targets.kcal)} kcal</Text></View>
        </View>
        <CalorieDial share={progress(eaten.kcal, targets.kcal)} />
      </View>
      <View style={styles.macros}>
        {macros.map(({ key, label, color }) => (
          <View key={key} style={styles.macro}>
            <View style={styles.macroHead}>
              <View style={[styles.dot, { backgroundColor: color }]} />
              <Text style={styles.macroLabel}>{label}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { backgroundColor: color, width: `${100 * progress(eaten[key], targets[key])}%` }]} />
            </View>
            <Text style={styles.label}>
              <Text style={styles.statValue}>{Math.round(eaten[key])}</Text> / {Math.round(targets[key])} g
            </Text>
          </View>
        ))}
      </View>
    </ObsidianCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16 },
  top: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  readout: { flex: 1, minWidth: 0 },
  dial: { width: '43%', maxWidth: 170, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#B2EE37', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  value: { color: '#F5F7F2', fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -2, marginVertical: 5 },
  unit: { color: '#C4CEC4', fontSize: 15, fontWeight: '700', letterSpacing: 0 },
  stat: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10, marginTop: 4 },
  label: { color: '#A8B5AA', fontSize: 11 },
  statValue: { color: '#F5F7F2', fontSize: 12, fontWeight: '800' },
  macros: { flexDirection: 'row', gap: 10, marginTop: 15, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#253127' },
  macro: { flex: 1, minWidth: 0 },
  macroHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 2 },
  macroLabel: { color: '#F1F5F0', fontSize: 11, fontWeight: '800', flexShrink: 1 },
  track: { height: 7, borderRadius: 5, backgroundColor: '#28332A', marginTop: 8, marginBottom: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
});

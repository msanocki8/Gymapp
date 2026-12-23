import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MuscleEngagementMap } from '@/components/muscle-engagement-map';
import { muscleVolumeColors } from '@/constants/muscle-volume';
import type { AnalysisPeriod, MuscleId, MuscleStatus, MuscleVolume } from '@/lib/muscle-volume';

const statuses = [
  ['below', 'Niska'],
  ['in-range', 'W zakresie'],
  ['warning', 'Wysoka'],
  ['no-stimulus', 'Bez serii'],
] as const satisfies readonly (readonly [MuscleStatus, string])[];

const views = [
  ['front', 'Przód'],
  ['both', 'Oba widoki'],
  ['back', 'Tył'],
] as const;

const formatSets = (value: number) => String(value).replace('.', ',');

export function MuscleVolumePanel({
  volumes, sessionVolumes, weeklyVolumes, period, onPeriodChange,
}: {
  volumes: MuscleVolume[];
  sessionVolumes: MuscleVolume[];
  weeklyVolumes: MuscleVolume[];
  period: AnalysisPeriod;
  onPeriodChange: (period: AnalysisPeriod) => void;
}) {
  const [view, setView] = useState<(typeof views)[number][0]>('both');
  const [selectedId, setSelectedId] = useState<MuscleId>('chest');
  const [expanded, setExpanded] = useState(false);
  const selected = volumes.find((muscle) => muscle.muscleId === selectedId) ?? volumes[0];
  const color = selected ? muscleVolumeColors[selected.status] : undefined;

  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <Text style={styles.title}>Objętość</Text>
        <View accessibilityRole="tablist" style={styles.toggle}>
          <Tab label="Sesja" active={period === 'session'} onPress={() => onPeriodChange('session')} />
          <Tab label="Tydzień" active={period === 'week'} onPress={() => onPeriodChange('week')} />
        </View>
      </View>

      <View style={styles.card}>
        <LinearGradient colors={['#151815', '#090C09']} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.figures}>
          {(['front', 'back'] as const).filter((side) => view === 'both' || side === view).map((side) => (
            <View key={side} style={styles.figure}>
              <MuscleEngagementMap
                view={side}
                onViewChange={setView}
                volumes={volumes}
                selectedMuscleId={selected?.muscleId}
                onMuscleSelect={setSelectedId}
                showControls={false}
                compact={view === 'both'}
              />
            </View>
          ))}
        </View>
        <View accessibilityRole="tablist" style={[styles.toggle, styles.viewToggle]}>
          {views.map(([key, label]) => (
            <Tab key={key} label={label} active={view === key} onPress={() => setView(key)} />
          ))}
        </View>
        <View style={styles.summary}>
          {statuses.map(([status, label]) => (
            <View key={status} style={styles.stat}>
              <View style={styles.inline}>
                <View style={[styles.dot, { backgroundColor: muscleVolumeColors[status] }]} />
                <Text style={styles.number}>{volumes.filter((muscle) => muscle.status === status).length}</Text>
              </View>
              <Text style={styles.small}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {selected && (
        <View style={[styles.card, styles.detail]}>
          <Text style={styles.eyebrow}>WYBRANA PARTIA</Text>
          <View style={styles.row}>
            <Text style={[styles.title, styles.detailTitle]}>{selected.name}</Text>
            <Text style={[styles.badge, { color }]}>{statuses.find(([status]) => status === selected.status)?.[1]}</Text>
          </View>
          <View style={styles.figures}>
            <SeriesBar label="Sesja" volume={sessionVolumes.find((muscle) => muscle.muscleId === selected.muscleId)} />
            <SeriesBar label="Tydzień" volume={weeklyVolumes.find((muscle) => muscle.muscleId === selected.muscleId)} />
          </View>
          <Text style={styles.small}>
            {period === 'session' ? 'Zakres sesji' : 'Zakres tygodnia'} {selected.range.preferredMin}–{selected.range.preferredMax} · Wysoka objętość od {selected.range.warningFrom}
          </Text>
        </View>
      )}

      <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={[styles.row, styles.listRow]}>
          <Text style={styles.label}>Wszystkie partie</Text>
          <Text style={styles.eyebrow}>{volumes.length} {expanded ? '⌃' : '⌄'}</Text>
        </Pressable>
        {expanded && volumes.map((muscle) => (
          <Pressable key={muscle.muscleId} accessibilityRole="button" accessibilityState={{ selected: selected?.muscleId === muscle.muscleId }}
            onPress={() => { setSelectedId(muscle.muscleId); setExpanded(false); }} style={[styles.row, styles.muscleRow]}>
            <Text style={styles.label}>{muscle.name}</Text>
            <Text style={[styles.label, { color: muscleVolumeColors[muscle.status] }]}>{formatSets(muscle.performedSets)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.small}>Seria główna liczy się jako 1, pomocnicza jako 0,5. Biała kreska oznacza początek orientacyjnego zakresu.</Text>
    </View>
  );
}

function Tab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress}
      style={[styles.tab, active && styles.activeTab]}>
      <Text style={[styles.small, active && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

function SeriesBar({ label, volume }: { label: string; volume?: MuscleVolume }) {
  const count = volume?.performedSets ?? 0;
  const scale = Math.max(1, count, volume?.range.warningFrom ?? 0);
  return (
    <View style={styles.figure}>
      <View style={styles.row}>
        <Text style={styles.small}>{label}</Text>
        <Text style={styles.label}>{formatSets(count)} serii</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${100 * count / scale}%`, backgroundColor: muscleVolumeColors[volume?.status ?? 'no-stimulus'] }]} />
        {volume && <View style={[styles.marker, { left: `${100 * volume.range.preferredMin / scale}%` }]} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, marginTop: 16 },
  card: { backgroundColor: '#0E120E', borderWidth: 1, borderColor: '#303B26', borderRadius: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: '#F3F6F0', fontSize: 19, fontWeight: '900' },
  toggle: { flexDirection: 'row', alignItems: 'center', padding: 3, borderRadius: 24, borderWidth: 1, borderColor: '#2A3429', backgroundColor: '#111610' },
  tab: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 20 },
  activeTab: { backgroundColor: '#26381D' },
  activeLabel: { color: '#B5EC49', fontWeight: '800' },
  viewToggle: { alignSelf: 'center', marginBottom: 12 },
  figures: { flexDirection: 'row', gap: 8, paddingHorizontal: 8 },
  figure: { flex: 1, minWidth: 0 },
  summary: { flexDirection: 'row', paddingVertical: 11, borderTopWidth: 1, borderColor: '#273027' },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 2 },
  number: { color: '#F3F6F0', fontSize: 20, fontWeight: '900' },
  small: { color: '#AAB6AA', fontSize: 11, lineHeight: 16 },
  detail: { padding: 14, gap: 9 },
  detailTitle: { flex: 1 },
  eyebrow: { color: '#B5EC49', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  badge: { backgroundColor: '#1C2518', borderRadius: 16, paddingHorizontal: 8, paddingVertical: 5, fontSize: 10, fontWeight: '800' },
  label: { color: '#F3F6F0', fontSize: 13, fontWeight: '800' },
  listRow: { minHeight: 48, paddingHorizontal: 14 },
  muscleRow: { minHeight: 44, paddingHorizontal: 14, borderTopWidth: 1, borderColor: '#273027' },
  track: { height: 7, borderRadius: 4, backgroundColor: '#293229', marginTop: 6 },
  fill: { height: 7, borderRadius: 4 },
  marker: { position: 'absolute', top: -2, height: 11, width: 2, borderRadius: 1, backgroundColor: '#E9EEE6' },
});

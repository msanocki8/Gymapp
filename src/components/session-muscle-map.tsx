import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MuscleEngagementMap, type BodyView } from '@/components/muscle-engagement-map';
import { ObsidianCard } from '@/components/obsidian-card';
import { exerciseLibrary } from '@/constants/exercise-library';
import { muscleVolumeColors } from '@/constants/muscle-volume';
import type { WorkoutSession } from '@/hooks/use-gym-app';
import { calculateMuscleVolume, type MuscleId, type MuscleStatus } from '@/lib/muscle-volume';
import { useCustomExercises } from '@/lib/custom-exercise-store';

const FRONT = new Set<MuscleId>(['chest', 'upperChest', 'frontDelts', 'biceps', 'quads', 'abs', 'obliques']);
const BACK = new Set<MuscleId>(['lats', 'upperBack', 'traps', 'lowerBack', 'rearDelts', 'triceps', 'glutes', 'hamstrings']);
const VISIBLE = 5;

// Mapa ma u siebie stałą wysokość 336 – w karcie pokazujemy ją pomniejszoną do 140 × 290.
const MAP_BOX_HEIGHT = 300;
const MAP_NATIVE_HEIGHT = 336;
const MAP_SCALE = MAP_BOX_HEIGHT / MAP_NATIVE_HEIGHT;

const SHORT_NAMES: Record<MuscleId, string> = {
  chest: 'Klatka',
  upperChest: 'Górna klatka',
  lats: 'Najszersze',
  upperBack: 'Środek pleców',
  traps: 'Czworoboczne',
  lowerBack: 'Prostowniki',
  frontDelts: 'Przedni bark',
  lateralDelts: 'Boczny bark',
  rearDelts: 'Tylny bark',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Przedramiona',
  quads: 'Czworogłowe',
  hamstrings: 'Dwugłowe uda',
  glutes: 'Pośladki',
  adductors: 'Przywodziciele',
  calves: 'Łydki',
  abs: 'Brzuch',
  obliques: 'Skośne brzucha',
};

const STATUS_LABEL: Record<Exclude<MuscleStatus, 'no-stimulus'>, string> = {
  below: 'mało',
  'in-range': 'w zakresie',
  warning: 'dużo',
};

function formatSets(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');
}

function partsLabel(count: number) {
  if (count === 1) return '1 partia';
  return `${count} ${count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'partie' : 'partii'}`;
}

/**
 * Mapa mięśni jednego zapisanego treningu (wariant 1: mapa po lewej, lista 5 partii po prawej).
 * Kolory jak w trakcie treningu: niebieski mało, zielony w zakresie, czerwony dużo. Serie główne 1,0, pomocnicze 0,5.
 */
export function SessionMuscleMap({ session }: { session: WorkoutSession }) {
  const { items: customExercises } = useCustomExercises();
  const { width: screenWidth } = useWindowDimensions();
  const mapWidth = Math.min(156, Math.max(132, (screenWidth - 64) * 0.46));
  const mapNativeWidth = mapWidth / MAP_SCALE;
  const volumes = useMemo(
    () =>
      calculateMuscleVolume({
        period: 'session',
        // Zapisane w historii serie są wykonane.
        exercises: (session.exercisePerformance ?? []).map((exercise) => ({
          // Starsze zapisy mogą nie mieć id – szukamy po nazwie, jak w statystykach Historii.
          exerciseId: exercise.exerciseId ?? customExercises.find((item) => item.name === exercise.name)?.id
            ?? exerciseLibrary.find((item) => item.name === exercise.name)?.id,
          name: exercise.name,
          sets: exercise.sets.map(() => ({ completed: true })),
        })),
      }),
    [customExercises, session.exercisePerformance],
  );
  const worked = useMemo(
    () => volumes.filter((muscle) => muscle.performedSets > 0).sort((a, b) => b.performedSets - a.performedSets),
    [volumes],
  );
  const frontCount = worked.filter((muscle) => FRONT.has(muscle.muscleId)).length;
  const backCount = worked.filter((muscle) => BACK.has(muscle.muscleId)).length;
  const [manualView, setManualView] = useState<BodyView | null>(null);
  const view = manualView ?? (backCount > frontCount ? 'back' : 'front');
  const [selectedId, setSelectedId] = useState<MuscleId | null>(null);
  const [expanded, setExpanded] = useState(false);
  const selected = worked.find((muscle) => muscle.muscleId === selectedId) ?? worked[0];
  const list = expanded ? worked : worked.slice(0, VISIBLE);

  const select = (muscleId: MuscleId) => {
    setSelectedId(muscleId);
    if (FRONT.has(muscleId)) setManualView('front');
    else if (BACK.has(muscleId)) setManualView('back');
  };

  return (
    <ObsidianCard contentStyle={styles.card}>
      <View style={styles.head}>
        <View>
          <Text style={styles.eyebrow}>MAPA MIĘŚNI</Text>
          <Text style={styles.title}>Zaangażowane mięśnie</Text>
        </View>
        <Text style={styles.count}>{partsLabel(worked.length)}</Text>
      </View>

      {worked.length === 0 ? (
        <Text style={styles.empty}>Ten trening nie ma danych o mięśniach (ćwiczenia spoza biblioteki).</Text>
      ) : (
        <>
          <View style={styles.viewControls}>
            <Text style={styles.viewLabel}>WIDOK</Text>
            <View accessibilityRole="toolbar" style={styles.viewToggle}>
              {(['front', 'back'] as const).map((perspective) => {
                const selectedView = view === perspective;
                return (
                  <Pressable
                    key={perspective}
                    accessibilityRole="button"
                    accessibilityLabel={`Pokaż widok ${perspective === 'front' ? 'z przodu' : 'z tyłu'}`}
                    accessibilityState={{ selected: selectedView }}
                    onPress={() => setManualView(perspective)}
                    style={[styles.viewButton, selectedView && styles.viewButtonSelected]}>
                    <Text style={[styles.viewButtonText, selectedView && styles.viewButtonTextSelected]}>
                      {perspective === 'front' ? 'PRZÓD' : 'TYŁ'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.split}>
            <View style={[styles.mapBox, { width: mapWidth }]}>
              <View style={[styles.mapScaled, { left: (mapWidth - mapNativeWidth) / 2, width: mapNativeWidth }]}>
                <MuscleEngagementMap
                  view={view}
                  onViewChange={setManualView}
                  volumes={volumes}
                  selectedMuscleId={selected?.muscleId}
                  onMuscleSelect={(muscleId) => setSelectedId(muscleId)}
                  showControls={false}
                />
              </View>
            </View>

            <View style={styles.side}>
              {list.map((muscle) => {
                const on = muscle.muscleId === selected?.muscleId;
                return (
                  <Pressable
                    key={muscle.muscleId}
                    accessibilityRole="button"
                    accessibilityLabel={`${muscle.name}: ${formatSets(muscle.performedSets)} serii, ${STATUS_LABEL[muscle.status as keyof typeof STATUS_LABEL] ?? ''}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => select(muscle.muscleId)}
                    style={[styles.item, on && styles.itemOn]}>
                    <View style={[styles.dot, { backgroundColor: muscleVolumeColors[muscle.status] }]} />
                    <Text style={[styles.itemName, on && styles.itemNameOn]} numberOfLines={1}>{SHORT_NAMES[muscle.muscleId]}</Text>
                    <Text style={styles.itemSets}>{formatSets(muscle.performedSets)}</Text>
                  </Pressable>
                );
              })}
              {worked.length > VISIBLE ? (
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setExpanded((value) => !value)} style={styles.more}>
                  <Text style={styles.moreText}>{expanded ? 'mniej' : `+${worked.length - VISIBLE} więcej`}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.legend}>
            {(['below', 'in-range', 'warning'] as const).map((status) => (
              <View key={status} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: muscleVolumeColors[status] }]} />
                <Text style={styles.legendText}>{STATUS_LABEL[status]}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ObsidianCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16 },
  head: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  title: { color: '#F5F7F2', fontSize: 19, fontWeight: '900', marginTop: 2 },
  count: { color: '#7F8983', fontSize: 11.5, fontWeight: '700' },
  empty: { color: '#7F8983', fontSize: 12.5, lineHeight: 18 },
  viewControls: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center' },
  viewLabel: { color: '#7F8983', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  viewToggle: {
    backgroundColor: 'rgba(7,12,9,0.9)',
    borderColor: 'rgba(183,255,53,0.24)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 3,
  },
  viewButton: { borderRadius: 999, justifyContent: 'center', minHeight: 32, paddingHorizontal: 10 },
  viewButtonSelected: { backgroundColor: 'rgba(183,255,53,0.16)' },
  viewButtonText: { color: '#9BA89C', fontSize: 9, fontWeight: '900', letterSpacing: 0.55 },
  viewButtonTextSelected: { color: '#B7FF35' },
  split: { columnGap: 10, flexDirection: 'row' },
  mapBox: { height: MAP_BOX_HEIGHT, overflow: 'hidden' },
  mapScaled: {
    height: MAP_NATIVE_HEIGHT,
    position: 'absolute',
    top: (MAP_BOX_HEIGHT - MAP_NATIVE_HEIGHT) / 2,
    transform: [{ scale: MAP_SCALE }],
  },
  side: { flex: 1, gap: 4, justifyContent: 'center', minWidth: 0 },
  item: { alignItems: 'center', borderRadius: 10, columnGap: 7, flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 6 },
  itemOn: { backgroundColor: 'rgba(163,230,53,0.08)' },
  itemName: { color: '#C9D1CB', flex: 1, fontSize: 12, fontWeight: '800', minWidth: 0 },
  itemNameOn: { color: '#F5F7F2' },
  itemSets: { color: '#7F8983', fontSize: 12, fontVariant: ['tabular-nums'], fontWeight: '900' },
  dot: { borderRadius: 4, height: 8, width: 8 },
  more: { paddingHorizontal: 8, paddingVertical: 4 },
  moreText: { color: '#A3E635', fontSize: 11.5, fontWeight: '900' },
  legend: { alignItems: 'center', columnGap: 12, flexDirection: 'row' },
  legendItem: { alignItems: 'center', columnGap: 5, flexDirection: 'row' },
  legendText: { color: '#7F8983', fontSize: 11, fontWeight: '700' },
});

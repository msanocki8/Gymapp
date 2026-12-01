import { LinearGradient } from 'expo-linear-gradient';
import { useRef } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import { AmbientBackground } from '@/components/ambient-background';
import { APP_BOTTOM_BAR_CONTENT_HEIGHT } from '@/components/app-bottom-bar';
import { ObsidianCard } from '@/components/obsidian-card';
import { SessionMuscleMap } from '@/components/session-muscle-map';
import { exerciseLibrary } from '@/constants/exercise-library';
import type { WorkoutSession } from '@/hooks/use-gym-app';

const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const RING = 96;
const RING_STROKE = 10;
const RING_R = (RING - RING_STROKE) / 2 - 3;
const RING_C = 2 * Math.PI * RING_R;

function toNumber(value: string | undefined) {
  const numericPart = String(value ?? '').match(/\d+(?:[.,]\d+)?/)?.[0];
  const parsed = Number(numericPart?.replace(',', '.') ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatKg(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded).replace('.', ',');
}

function formatThousands(value: number) {
  return Math.round(value).toLocaleString('pl-PL').replace(/ | /g, ' ');
}

function setsLabel(count: number) {
  if (count === 1) return '1 seria';
  return `${count} ${count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'serie' : 'serii'}`;
}

function formatWhen(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

const categoryById = new Map(exerciseLibrary.map((exercise) => [exercise.id, exercise.category]));
const categoryByName = new Map(exerciseLibrary.map((exercise) => [exercise.name, exercise.category]));

const heroShadow = Platform.select({
  web: { boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)' },
  default: { elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.55, shadowRadius: 18 },
}) ?? {};

function Icon({ d, color, size = 16 }: { d: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const ICON_BACK = 'M15 5l-7 7 7 7';
const ICON_SHARE = 'M12 4v11M7 9l5-5 5 5M5 14v5h14v-5';
const ICON_REPEAT = 'M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4';
const ICON_TRASH = 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3';

/**
 * Szczegóły zapisanego treningu: box z pierścieniem (ćwiczenia), czasem i 3 liczbami → Udostępnij / Powtórz / Usuń →
 * mapa mięśni → ćwiczenia z seriami w wierszach (najlepsza seria ★). Wzór: podglad-szczegoly-treningu-mapa.html.
 */
export function SessionDetails({
  session,
  onBack,
  onDelete,
  deleting,
  onRepeat,
}: {
  session: WorkoutSession;
  onBack: () => void;
  onDelete: () => void;
  deleting: boolean;
  /** Bez tego przycisk „Powtórz” się nie pokazuje (np. plan został usunięty). */
  onRepeat?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const exercises = session.exercisePerformance ?? [];
  const setCount = exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  const volume = exercises.reduce(
    (total, exercise) => total + exercise.sets.reduce((sum, set) => sum + toNumber(set.weight) * toNumber(set.reps), 0),
    0,
  );
  const heaviest = exercises.reduce(
    (max, exercise) => Math.max(max, ...exercise.sets.map((set) => toNumber(set.weight))),
    0,
  );
  const share = Math.min(1, session.totalExercises ? session.completedExercises / session.totalExercises : 0);

  const shareSummary = () => {
    const lines = [
      `${session.name} – ${formatWhen(session.completedAt)}`,
      `${session.duration} min · ${session.completedExercises}/${session.totalExercises} ćwiczeń · ${setsLabel(setCount)}`,
      ...exercises.map((exercise) => `• ${exercise.name}: ${exercise.sets.map((set) => `${set.weight || '—'}×${set.reps}`).join(', ')}`),
      'GymLog',
    ];
    const message = lines.join('\n');

    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.share) {
        void navigator.share({ text: message }).catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          if (typeof window !== 'undefined') {
            window.alert(`Nie udało się udostępnić treningu: ${error instanceof Error ? error.message : 'nieznany błąd'}`);
          }
        });
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(message).then(
          () => window.alert('Podsumowanie treningu skopiowano do schowka.'),
          (error: unknown) => window.alert(`Nie udało się skopiować podsumowania: ${error instanceof Error ? error.message : 'nieznany błąd'}`),
        );
        return;
      }

      window.alert(message);
      return;
    }

    void Share.share({ message }).catch((error: unknown) => {
      Alert.alert('Nie udało się udostępnić treningu', error instanceof Error ? error.message : 'Wystąpił nieznany błąd.');
    });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <AmbientBackground blurTarget={blurTarget} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: APP_BOTTOM_BAR_CONTENT_HEIGHT + insets.bottom + 12 }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Wróć do historii" hitSlop={8} onPress={onBack} style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}>
              <Icon d={ICON_BACK} color="#A3E635" size={18} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>PODSUMOWANIE TRENINGU</Text>
              <Text style={styles.title} numberOfLines={1}>{session.name}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Udostępnij trening" hitSlop={8} onPress={shareSummary} style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}>
              <Icon d={ICON_SHARE} color="#C9D1CB" />
            </Pressable>
          </View>

          {/* Box 1: pierścień + czas + 3 liczby, poświata od dołu */}
          <LinearGradient
            colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.06)', 'rgba(134,239,172,0.4)']}
            locations={[0, 0.5, 1]}
            style={[styles.heroEdge, heroShadow]}>
            <LinearGradient
              colors={['#0E110F', '#060807', '#030F07', '#05200D', '#083A1D']}
              locations={[0, 0.4, 0.6, 0.78, 1]}
              style={styles.hero}>
              <View style={styles.heroRow}>
                <View style={styles.ring}>
                  <Svg width={RING} height={RING}>
                    <Defs>
                      <SvgGradient id="sessionRing" x1="0" y1="0" x2="1" y2="1">
                        <Stop offset="0" stopColor="#22C55E" />
                        <Stop offset="1" stopColor="#A3E635" />
                      </SvgGradient>
                    </Defs>
                    <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke="rgba(255,255,255,0.08)" strokeWidth={RING_STROKE} fill="none" />
                    {share > 0 ? (
                      <Circle
                        cx={RING / 2}
                        cy={RING / 2}
                        r={RING_R}
                        stroke="url(#sessionRing)"
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={`${RING_C * share} ${RING_C}`}
                        transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                      />
                    ) : null}
                  </Svg>
                  <View style={styles.ringCenter}>
                    <Text style={styles.ringValue}>{session.completedExercises}/{session.totalExercises}</Text>
                    <Text style={styles.ringLabel}>ćwiczeń</Text>
                  </View>
                </View>
                <View style={styles.heroCopy}>
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>✓ ZAKOŃCZONY</Text>
                  </View>
                  <View style={styles.durationRow}>
                    <Text style={styles.duration}>{session.duration}</Text>
                    <Text style={styles.durationUnit}>min</Text>
                  </View>
                  <Text style={styles.heroMeta} numberOfLines={2}>
                    {session.focus ? `${session.focus.toUpperCase()} · ` : ''}{formatWhen(session.completedAt)}
                  </Text>
                </View>
              </View>
              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{setCount}</Text>
                  <Text style={styles.statLabel}>serii</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{formatThousands(volume)}</Text>
                  <Text style={styles.statLabel}>kg objętości</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{heaviest ? `${formatKg(heaviest)} kg` : '—'}</Text>
                  <Text style={styles.statLabel}>najciężej</Text>
                </View>
              </View>
            </LinearGradient>
          </LinearGradient>

          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={shareSummary} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <Icon d={ICON_SHARE} color="#C9D1CB" />
              <Text style={styles.actionText}>Udostępnij</Text>
            </Pressable>
            {onRepeat ? (
              <Pressable accessibilityRole="button" onPress={onRepeat} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <Icon d={ICON_REPEAT} color="#C9D1CB" />
                <Text style={styles.actionText}>Powtórz</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Usuń trening"
              accessibilityState={{ disabled: deleting }}
              disabled={deleting}
              onPress={onDelete}
              style={({ pressed }) => [styles.action, styles.delete, pressed && styles.pressed]}>
              {deleting ? <ActivityIndicator color="#F87171" size="small" /> : <Icon d={ICON_TRASH} color="#F87171" />}
              <Text style={[styles.actionText, styles.deleteText]}>Usuń</Text>
            </Pressable>
          </View>

          <SessionMuscleMap session={session} />

          <View style={styles.sectionHead}>
            <View>
              <Text style={styles.eyebrow}>SZCZEGÓŁY SESJI</Text>
              <Text style={styles.sectionTitle}>Ćwiczenia</Text>
            </View>
            <Text style={styles.sectionCount}>{exercises.length} zapisanych</Text>
          </View>

          {exercises.length === 0 ? (
            <ObsidianCard contentStyle={styles.emptyCard}>
              <Text style={styles.emptyText}>Ten trening nie ma zapisanych serii.</Text>
            </ObsidianCard>
          ) : (
            exercises.map((exercise, index) => {
              const scores = exercise.sets.map((set) => toNumber(set.weight) * toNumber(set.reps) || toNumber(set.reps) / 1000);
              const best = scores.indexOf(Math.max(...scores));
              const category = (exercise.exerciseId ? categoryById.get(exercise.exerciseId) : undefined) ?? categoryByName.get(exercise.name);
              return (
                <ObsidianCard key={`${exercise.name}-${index}`} contentStyle={styles.exercise}>
                  <View style={styles.exerciseHead}>
                    <View style={styles.number}>
                      <Text style={styles.numberText}>{String(index + 1).padStart(2, '0')}</Text>
                    </View>
                    <View style={styles.exerciseCopy}>
                      <Text style={styles.exerciseName} numberOfLines={1}>{exercise.name}</Text>
                      <Text style={styles.exerciseMeta}>{category ? `${category} · ` : ''}{setsLabel(exercise.sets.length)}</Text>
                    </View>
                  </View>
                  <View style={styles.rows}>
                    {exercise.sets.map((set, setIndex) => {
                      const isBest = setIndex === best && exercise.sets.length > 1;
                      const weight = toNumber(set.weight);
                      return (
                        <View key={setIndex} style={[styles.row, setIndex > 0 && styles.rowBorder, isBest && styles.rowBest]}>
                          <Text style={styles.rowIndex}>{setIndex + 1}</Text>
                          <Text style={styles.rowWeight}>{weight ? `${formatKg(weight)} kg` : 'masa ciała'}</Text>
                          <Text style={styles.rowReps}>× {set.reps || '—'}</Text>
                          <Text style={styles.rowStar}>{isBest ? '★' : ''}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ObsidianCard>
              );
            })
          )}

          {session.notes ? (
            <ObsidianCard contentStyle={styles.notes}>
              <Text style={styles.eyebrow}>NOTATKA</Text>
              <Text style={styles.notesText}>{session.notes}</Text>
            </ObsidianCard>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#000000', flex: 1, overflow: 'hidden' },
  flex: { flex: 1 },
  page: { alignSelf: 'center', gap: 12, maxWidth: 560, paddingHorizontal: 16, paddingTop: 12, width: '100%' },
  pressed: { opacity: 0.8 },
  header: { alignItems: 'center', columnGap: 12, flexDirection: 'row' },
  roundButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: '#F5F7F2', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },

  heroEdge: { borderRadius: 32, padding: 1 },
  hero: { borderRadius: 31, overflow: 'hidden', padding: 18 },
  heroRow: { alignItems: 'center', columnGap: 16, flexDirection: 'row' },
  ring: { alignItems: 'center', height: RING, justifyContent: 'center', width: RING },
  ringCenter: { alignItems: 'center', position: 'absolute' },
  ringValue: { color: '#F5F7F2', fontSize: 22, fontVariant: ['tabular-nums'], fontWeight: '900' },
  ringLabel: { color: '#9AA69F', fontSize: 10, fontWeight: '800' },
  heroCopy: { flex: 1, minWidth: 0 },
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(74,222,128,0.12)',
    borderColor: 'rgba(74,222,128,0.3)',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pillText: { color: '#86EFAC', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  durationRow: { alignItems: 'flex-end', columnGap: 4, flexDirection: 'row', marginTop: 8 },
  duration: { color: '#F5F7F2', fontSize: 44, fontVariant: ['tabular-nums'], fontWeight: '900', letterSpacing: -1, lineHeight: 46 },
  durationUnit: { color: '#C9D1CB', fontSize: 16, fontWeight: '900', marginBottom: 6 },
  heroMeta: { color: '#9AA69F', fontSize: 12, fontWeight: '700', marginTop: 6 },
  stats: { columnGap: 8, flexDirection: 'row', marginTop: 16 },
  stat: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 9,
  },
  statValue: { color: '#F5F7F2', fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '900' },
  statLabel: { color: '#8A948C', fontSize: 10, fontWeight: '800' },

  actions: { columnGap: 8, flexDirection: 'row' },
  action: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 14,
    borderWidth: 1,
    columnGap: 6,
    flex: 1,
    flexDirection: 'row',
    height: 44,
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: 4,
  },
  actionText: { color: '#C9D1CB', flexShrink: 1, fontSize: 12, fontWeight: '900' },
  delete: { backgroundColor: 'rgba(248,113,113,0.05)', borderColor: 'rgba(248,113,113,0.3)' },
  deleteText: { color: '#F87171' },

  sectionHead: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { color: '#F5F7F2', fontSize: 19, fontWeight: '900', marginTop: 2 },
  sectionCount: { color: '#7F8983', fontSize: 11.5, fontWeight: '700' },
  emptyCard: { padding: 16 },
  emptyText: { color: '#7F8983', fontSize: 13 },

  exercise: { paddingBottom: 14, paddingHorizontal: 14, paddingTop: 13 },
  exerciseHead: { alignItems: 'center', columnGap: 12, flexDirection: 'row' },
  number: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(163,230,53,0.35)',
    borderRadius: 10,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  numberText: { color: '#A3E635', fontSize: 12, fontWeight: '900' },
  exerciseCopy: { flex: 1, minWidth: 0 },
  exerciseName: { color: '#F5F7F2', fontSize: 14.5, fontWeight: '900' },
  exerciseMeta: { color: '#7F8983', fontSize: 11.5, fontWeight: '700' },
  rows: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
    overflow: 'hidden',
  },
  row: { alignItems: 'center', flexDirection: 'row', height: 36, paddingHorizontal: 12 },
  rowBorder: { borderTopColor: 'rgba(255,255,255,0.05)', borderTopWidth: 1 },
  rowBest: { backgroundColor: 'rgba(163,230,53,0.07)' },
  rowIndex: { color: '#5F6962', fontSize: 11.5, fontWeight: '900', width: 34 },
  rowWeight: { color: '#F5F7F2', flex: 1, fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '900' },
  rowReps: { color: '#9AA69F', fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '800', textAlign: 'right', width: 64 },
  rowStar: { color: '#A3E635', fontSize: 12, textAlign: 'right', width: 20 },
  notes: { gap: 6, padding: 16 },
  notesText: { color: '#C9D1CB', fontSize: 13.5, lineHeight: 20 },
});

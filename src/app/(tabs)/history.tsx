import { SymbolView } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { DimensionValue } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '@/components/ambient-background';
import { APP_BOTTOM_BAR_CONTENT_HEIGHT } from '@/components/app-bottom-bar';
import { HistoryMoreButton } from '@/components/history-more-button';
import { HistorySessionCard } from '@/components/history-session-card';
import { MuscleBars, ObsidianCard } from '@/components/obsidian-card';
import { SessionDetails } from '@/components/session-details';
import { exerciseLibrary } from '@/constants/exercise-library';
import { WorkoutSession, useGymApp } from '@/hooks/use-gym-app';
import { calculateMuscleVolume } from '@/lib/muscle-volume';
import { lastTrainedAtByArea, sumSetsByArea } from '@/lib/plan-muscles';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS_SHOWN = 8;
const RECENT_COUNT = 3;

function startOfWeek(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

function weekDateLabel(date: Date) {
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function workoutCountForm(count: number) {
  const lastTwoDigits = count % 100;
  const lastDigit = count % 10;
  if (count === 1) return 'trening';
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) return 'treningi';
  return 'treningów';
}

function setsLabel(count: number) {
  const rounded = Number.isInteger(count) ? count : Math.round(count * 10) / 10;
  if (rounded === 1) return '1 seria';
  const whole = Math.floor(rounded);
  if (whole === rounded && whole % 10 >= 2 && whole % 10 <= 4 && (whole % 100 < 12 || whole % 100 > 14)) return `${rounded} serie`;
  return `${String(rounded).replace('.', ',')} serii`;
}

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const { plans, sessions, sessionsLoading, sessionsError, reloadSessions, deleteSession } = useGymApp();
  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null);
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();

  useEffect(() => {
    if (!sessionId) return;
    const found = sessions.find((session) => session.id === sessionId);
    if (!found) return;
    startTransition(() => setSelectedSession(found));
    router.replace('/(tabs)/history');
  }, [sessionId, sessions, router]);

  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<'minutes' | 'workouts'>('minutes');
  const [now] = useState(() => Date.now());
  const totalMinutes = sessions.reduce((total, session) => total + session.duration, 0);
  const lastSevenDaysCount = sessions.filter((session) => session.completedAt >= now - 7 * DAY_MS).length;
  const thisWeekStart = startOfWeek(new Date(now));
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, index) => {
    const start = new Date(thisWeekStart);
    start.setDate(start.getDate() - (WEEKS_SHOWN - 1 - index) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const inWeek = sessions.filter((session) => session.completedAt >= start.getTime() && session.completedAt < end.getTime());
    return {
      key: start.getTime(),
      label: weekDateLabel(start),
      minutes: inWeek.reduce((total, session) => total + session.duration, 0),
      workouts: inWeek.length,
      current: index === WEEKS_SHOWN - 1,
    };
  });
  const chartValues = weeks.map((week) => (chartMetric === 'minutes' ? week.minutes : week.workouts));
  const chartMax = Math.max(1, ...chartValues);

  const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const areaSets = useMemo(() => sumSetsByArea(calculateMuscleVolume({
    exercises: [],
    sessions: sessions.map((session) => ({
      completedAt: session.completedAt,
      exercisePerformance: session.exercisePerformance?.map((exercise) => ({
        exerciseId: exercise.exerciseId ?? exerciseLibrary.find((item) => item.name === exercise.name)?.id,
        name: exercise.name,
        sets: exercise.sets.map((set) => ({ ...set, completed: true })),
      })),
    })),
    period: 'week',
    timeZone: localTimeZone,
  })), [sessions, localTimeZone]);
  const lastTrained = useMemo(() => lastTrainedAtByArea(sessions), [sessions]);
  const areaMax = Math.max(0, ...areaSets.map((area) => area.sets));
  const neglected = areaSets
    .filter((area) => area.sets === 0)
    .map((area) => ({ ...area, last: lastTrained.get(area.key) }))
    .sort((a, b) => (a.last ?? 0) - (b.last ?? 0))[0];
  const neglectedText = neglected && sessions.length > 0
    ? neglected.last
      ? `${neglected.label} bez serii od ${Math.max(1, Math.floor((now - neglected.last) / DAY_MS))} dni`
      : `${neglected.label} jeszcze bez żadnej serii`
    : null;

  const removeSession = async (session: WorkoutSession) => {
    setDeletingSessionId(session.id);
    setDeleteError(null);
    try {
      await deleteSession(session.id);
      setSelectedSession(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Nie udało się usunąć treningu.');
    } finally {
      setDeletingSessionId(null);
    }
  };
  const confirmRemoveSession = (session: WorkoutSession) => {
    const message = `Czy na pewno chcesz usunąć trening „${session.name}”?`;
    const onConfirm = () => { void removeSession(session); };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) onConfirm();
      return;
    }

    Alert.alert('Usunąć trening?', message, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Usuń', style: 'destructive', onPress: onConfirm },
    ]);
  };

  if (selectedSession) {
    const matchingPlan = plans.find((plan) => plan.name === selectedSession.name);
    return (
      <SessionDetails
        session={selectedSession}
        onBack={() => setSelectedSession(null)}
        onDelete={() => confirmRemoveSession(selectedSession)}
        deleting={deletingSessionId === selectedSession.id}
        onRepeat={matchingPlan
          ? () => router.push({ pathname: '/workout-session', params: { planId: matchingPlan.id } })
          : undefined}
      />
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <AmbientBackground blurTarget={blurTarget} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: APP_BOTTOM_BAR_CONTENT_HEIGHT + insets.bottom }}
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.header}>
            <View style={styles.flexShrink}>
              <Text style={styles.eyebrow}>STATYSTYKI</Text>
              <Text style={styles.title}>Historia</Text>
              <Text style={styles.subtitle}>Regularność robi robotę.</Text>
            </View>
            <View style={styles.headerIcon}>
              <SymbolView name={{ ios: 'chart.bar.xaxis', android: 'monitoring', web: 'monitoring' }} size={20} tintColor="#A3E635" />
            </View>
          </View>

          <ObsidianCard radius={24} contentStyle={styles.statsRow}>
            {[
              { value: String(sessions.length), unit: '', label: workoutCountForm(sessions.length).toUpperCase(), color: '#A3E635' },
              {
                value: totalMinutes >= 60 ? String(Math.floor(totalMinutes / 60)) : String(totalMinutes),
                unit: totalMinutes >= 60 ? ' h' : ' min',
                label: 'W RUCHU',
                color: '#4ADE80',
              },
              { value: String(lastSevenDaysCount), unit: '', label: 'OSTATNIE 7 DNI', color: '#BEF264' },
            ].map((stat, index) => (
              <View key={stat.label} style={[styles.stat, index < 2 && styles.statDivider]}>
                <Text style={styles.statValue}>
                  {sessionsLoading ? '…' : stat.value}
                  <Text style={styles.statUnit}>{stat.unit}</Text>
                </Text>
                <Text numberOfLines={1} style={styles.statLabel}>{stat.label}</Text>
                <View style={[styles.statLine, { backgroundColor: stat.color }]} />
              </View>
            ))}
          </ObsidianCard>

          <ObsidianCard radius={24} contentStyle={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.flexShrink}>
                <Text style={styles.cardTitle}>{chartMetric === 'minutes' ? 'Minuty' : 'Treningi'}</Text>
                <Text style={styles.cardSubtitle}>ostatnie {WEEKS_SHOWN} tygodni</Text>
              </View>
              <View accessibilityRole="tablist" style={styles.toggle}>
                {(['workouts', 'minutes'] as const).map((metric) => {
                  const selected = chartMetric === metric;
                  return (
                    <Pressable
                      key={metric}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() => setChartMetric(metric)}
                      style={[styles.toggleItem, selected && styles.toggleItemOn]}>
                      <Text style={[styles.toggleText, selected && styles.toggleTextOn]}>
                        {metric === 'minutes' ? 'Minuty' : 'Treningi'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.chart}>
              {weeks.map((week, index) => {
                const value = chartValues[index];
                return (
                  <View
                    key={week.key}
                    style={styles.chartColumn}
                    accessible
                    accessibilityLabel={`Tydzień ${week.label}: ${value} ${chartMetric === 'minutes' ? 'minut' : workoutCountForm(value)}`}>
                    {value > 0 ? <Text style={styles.chartValue}>{value}</Text> : null}
                    {value > 0 ? (
                      <LinearGradient
                        colors={['#BEF264', '#22C55E']}
                        style={[
                          styles.chartBar,
                          { height: `${Math.max(8, Math.round((value / chartMax) * 82))}%` as DimensionValue },
                          week.current && styles.chartBarCurrent,
                        ]}
                      />
                    ) : (
                      <View style={styles.chartBarEmpty} />
                    )}
                    <Text style={[styles.chartLabel, week.current && styles.chartLabelCurrent]}>{week.label}</Text>
                  </View>
                );
              })}
            </View>
          </ObsidianCard>

          <ObsidianCard radius={24} contentStyle={styles.card}>
            <Text style={styles.cardTitle}>Mięśnie w tym tygodniu</Text>
            <Text style={styles.cardSubtitle}>serie główne + pomocnicze (0,5)</Text>
            <View style={styles.musclesBars}>
              <MuscleBars
                labelWidth={74}
                rows={areaSets.map((area) => ({
                  key: area.key,
                  label: area.label,
                  share: areaMax > 0 ? area.sets / areaMax : 0,
                  caption: setsLabel(area.sets),
                }))}
              />
            </View>
            {neglectedText ? <Text style={styles.warning}>{neglectedText}</Text> : null}
          </ObsidianCard>

          <View style={styles.sectionHeader}>
            <View style={styles.flexShrink}>
              <Text style={styles.eyebrow}>{sessions.length} {sessions.length === 1 ? 'ZAPISANY' : sessions.length >= 2 && sessions.length <= 4 ? 'ZAPISANE' : 'ZAPISANYCH'}</Text>
              <Text style={styles.sectionTitle}>Ostatnie treningi</Text>
            </View>
          </View>
          {deleteError ? (
            <Text accessibilityRole="alert" style={styles.errorText}>{deleteError}</Text>
          ) : null}
          {sessionsLoading ? (
            <ObsidianCard contentStyle={styles.infoCard}>
              <ActivityIndicator color="#A3E635" />
              <Text style={styles.infoText}>Wczytywanie historii treningów…</Text>
            </ObsidianCard>
          ) : sessionsError ? (
            <ObsidianCard contentStyle={styles.errorCard}>
              <Text accessibilityRole="alert" style={styles.errorText}>{sessionsError}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => { void reloadSessions(); }}
                style={styles.retryButton}>
                <Text style={styles.retryText}>Spróbuj ponownie</Text>
              </Pressable>
            </ObsidianCard>
          ) : sessions.length > 0 ? (
            <View style={styles.list}>
              {sessions.slice(0, RECENT_COUNT).map((session) => (
                <HistorySessionCard key={session.id} session={session} onPress={() => setSelectedSession(session)} />
              ))}
              <HistoryMoreButton sessions={sessions} shown={RECENT_COUNT} onPress={() => router.push('/history-calendar')} />
            </View>
          ) : (
            <ObsidianCard contentStyle={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Tu pojawi się Twój progres</Text>
              <Text style={styles.emptyText}>
                Zakończony trening zapisze się automatycznie. Na razie nie ma tu żadnych wpisów.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/workout-flow')}
                style={styles.emptyButton}>
                <Text style={styles.emptyButtonText}>Wybierz trening</Text>
              </Pressable>
            </ObsidianCard>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#000000', flex: 1, overflow: 'hidden' },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1, minWidth: 0 },
  page: { alignSelf: 'center', gap: 12, maxWidth: 560, paddingHorizontal: 18, paddingTop: 20, width: '100%' },
  header: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  eyebrow: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  title: { color: '#F5F7F6', fontSize: 32, fontWeight: '900', letterSpacing: -0.8, marginTop: 4 },
  subtitle: { color: '#8A948C', fontSize: 13.5, marginTop: 2 },
  headerIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(4,8,6,0.6)',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 16,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  statsRow: { flexDirection: 'row', paddingVertical: 16 },
  stat: { alignItems: 'center', flex: 1, minWidth: 0, paddingHorizontal: 4 },
  statDivider: { borderRightColor: 'rgba(255,255,255,0.07)', borderRightWidth: 1 },
  statValue: { color: '#F5F7F6', fontSize: 25, fontWeight: '900' },
  statUnit: { color: '#7F8983', fontSize: 13, fontWeight: '700' },
  statLabel: { color: '#7F8983', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.9, marginTop: 2 },
  statLine: { borderRadius: 2, height: 3, marginTop: 8, width: 26 },
  card: { padding: 16 },
  cardHeader: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  cardTitle: { color: '#F5F7F6', fontSize: 17, fontWeight: '900' },
  cardSubtitle: { color: '#7F8983', fontSize: 12, marginTop: 2 },
  toggle: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 999, flexDirection: 'row', padding: 3 },
  toggleItem: { borderRadius: 999, justifyContent: 'center', minHeight: 32, paddingHorizontal: 11 },
  toggleItemOn: { backgroundColor: 'rgba(163,230,53,0.16)' },
  toggleText: { color: '#7F8983', fontSize: 11.5, fontWeight: '800' },
  toggleTextOn: { color: '#D9F99D' },
  chart: { alignItems: 'flex-end', flexDirection: 'row', gap: 7, height: 150, marginTop: 16 },
  chartColumn: { alignItems: 'center', flex: 1, gap: 5, height: '100%', justifyContent: 'flex-end' },
  chartValue: { color: '#C9D1CB', fontSize: 10, fontWeight: '800' },
  chartBar: { borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, width: '100%' },
  chartBarCurrent: { borderColor: '#E8FFAA', borderWidth: 1.5 },
  chartBarEmpty: { backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 4, height: 8, width: '100%' },
  chartLabel: { color: '#7F8983', fontSize: 10, fontWeight: '800' },
  chartLabelCurrent: { color: '#A3E635' },
  musclesBars: { marginTop: 12 },
  warning: { color: '#FACC15', fontSize: 12.5, fontWeight: '700', marginTop: 10 },
  sectionHeader: { flexDirection: 'row', marginTop: 10 },
  sectionTitle: { color: '#F5F7F6', fontSize: 19, fontWeight: '900', marginTop: 3 },
  list: { gap: 10 },
  infoCard: { alignItems: 'center', flexDirection: 'row', gap: 12, padding: 18 },
  infoText: { color: '#C9D1CB', fontSize: 13, fontWeight: '600' },
  errorCard: { gap: 12, padding: 18 },
  errorText: { color: '#FECACA', fontSize: 13, lineHeight: 19 },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  retryText: { color: '#F5F7F6', fontSize: 13, fontWeight: '800' },
  emptyCard: { gap: 8, padding: 18 },
  emptyTitle: { color: '#F5F7F6', fontSize: 16, fontWeight: '900' },
  emptyText: { color: '#8A948C', fontSize: 13, lineHeight: 19 },
  emptyButton: {
    alignItems: 'center',
    backgroundColor: '#A3E635',
    borderRadius: 16,
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 48,
  },
  emptyButtonText: { color: '#07150C', fontSize: 14, fontWeight: '900' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
});

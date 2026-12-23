import { SymbolView } from 'expo-symbols';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '@/components/ambient-background';
import { APP_BOTTOM_BAR_CONTENT_HEIGHT } from '@/components/app-bottom-bar';
import { GymFlame } from '@/components/gym-flame';
import { HistorySessionCard } from '@/components/history-session-card';
import { MuscleBars, ObsidianCard } from '@/components/obsidian-card';
import { SessionDetails } from '@/components/session-details';
import { exerciseLibrary } from '@/constants/exercise-library';
import { WorkoutSession, useGymApp } from '@/hooks/use-gym-app';
import { calculateMuscleVolume } from '@/lib/muscle-volume';
import { lastTrainedAtByArea, sumSetsByArea } from '@/lib/plan-muscles';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS_SHOWN = 8;

function isTimerSession(session: WorkoutSession) {
  return session.focus.startsWith('Sporty walki · ') && / · \d+ rund$/.test(session.name);
}

function dayActivity(sessions: WorkoutSession[] = []) {
  if (!sessions.length) return undefined;
  const timers = sessions.filter(isTimerSession).length;
  if (timers === 0) return { variant: 'lit', label: 'trening siłowy' } as const;
  if (timers === sessions.length) return { variant: 'timer', label: 'trening z timerem' } as const;
  return { variant: 'mixed', label: 'trening siłowy i trening z timerem' } as const;
}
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

  const [pickedDate, setPickedDate] = useState<Date | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);
  const [musclesOpen, setMusclesOpen] = useState(false);
  const activeDate = pickedDate ?? new Date(sessions.reduce((latest, session) => Math.max(latest, session.completedAt), 0) || now);
  const month = new Date(activeDate.getFullYear(), activeDate.getMonth() + monthOffset, 1);
  const monthStartOffset = (month.getDay() + 6) % 7;
  const monthLength = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dayKey = (date: Date) => date.toDateString();
  const sessionsByDay = new Map<string, WorkoutSession[]>();
  for (const session of sessions) {
    const key = dayKey(new Date(session.completedAt));
    sessionsByDay.set(key, [...(sessionsByDay.get(key) ?? []), session]);
  }
  const pickedSessions = sessionsByDay.get(dayKey(activeDate)) ?? [];
  const chartPoints = chartValues.map((value, index) => ({ x: 17 + index * 44, y: 96 - value / chartMax * 70 }));
  const chartPath = chartPoints.map(({ x, y }, index) => {
    if (index === 0) return `M${x} ${y}`;
    return `C${x - 22} ${chartPoints[index - 1].y} ${x - 22} ${y} ${x} ${y}`;
  }).join(' ');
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
              <Text style={[styles.cardTitle, { textTransform: 'capitalize' }]}>
                {month.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}
              </Text>
              <View style={styles.monthControls}>
                {[-1, 1].map((step) => (
                  <Pressable
                    key={step}
                    accessibilityRole="button"
                    accessibilityLabel={step < 0 ? 'Poprzedni miesiąc' : 'Następny miesiąc'}
                    hitSlop={{ top: 5, bottom: 5 }}
                    onPress={() => setMonthOffset((offset) => offset + step)}
                    style={({ pressed }) => [styles.monthControl, pressed && styles.monthPressed]}>
                    <Svg width={20} height={20} viewBox="0 0 24 24">
                      <Path
                        d={step < 0 ? 'M15 5L8 12L15 19' : 'M9 5L16 12L9 19'}
                        fill="none"
                        stroke="#B2ED48"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </Pressable>
                ))}
                <View pointerEvents="none" style={styles.monthDivider} />
              </View>
            </View>
            <View style={styles.calendarGrid}>
              {['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map(day => <Text key={day} style={styles.weekday}>{day}</Text>)}
              {Array.from({ length: monthStartOffset }, (_, index) => <View key={`blank-${index}`} style={styles.dayCell} />)}
              {Array.from({ length: monthLength }, (_, index) => {
                const date = new Date(month.getFullYear(), month.getMonth(), index + 1);
                const key = dayKey(date);
                const selected = key === dayKey(activeDate);
                const activity = dayActivity(sessionsByDay.get(key));
                return (
                  <View key={key} style={styles.dayCell}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={date.toLocaleDateString('pl-PL', { dateStyle: 'full' }) + (activity ? ', ' + activity.label : '')}
                      accessibilityState={{ selected }}
                      onPress={() => { setPickedDate(date); setMonthOffset(0); }}
                      style={({ pressed }) => [styles.dayButton, pressed && styles.dayPressed]}>
                      {activity && (
                        <View pointerEvents="none" style={styles.dayFlame}>
                          <GymFlame size={36} variant={activity.variant} />
                        </View>
                      )}
                      <Text
                        maxFontSizeMultiplier={activity ? 1.12 : 1.4}
                        style={[styles.dayText, selected && styles.dayTextSelected, activity && styles.dayTextTrained]}>
                        {index + 1}
                      </Text>
                      {selected && <View style={styles.dayIndicator} />}
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <View style={styles.dayResults}>
              <Text style={styles.eyebrow}>{activeDate.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</Text>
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
          ) : pickedSessions.length ? (
              <View style={styles.list}>
                {pickedSessions.map(session => (
                  <HistorySessionCard key={session.id} session={session} onPress={() => setSelectedSession(session)} />
                ))}
              </View>
            ) : <Text style={styles.cardSubtitle}>Brak zapisanych treningów</Text>}
            </View>
          </ObsidianCard>

          <ObsidianCard radius={24} contentStyle={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.flexShrink}>
                <Text style={styles.cardTitle}>Aktywność</Text>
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
            <Svg width="100%" height={143} viewBox="0 0 342 122" accessibilityLabel={weeks.map((week, index) => `${week.label}: ${chartValues[index]}`).join(', ')}>
              <Defs>
                <LinearGradient id="historyFill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor="#A3E635" stopOpacity={0.4} />
                  <Stop offset="100%" stopColor="#4ADE80" stopOpacity={0.03} />
                </LinearGradient>
              </Defs>
              {[26, 50, 74, 98].map(y => <Path key={y} d={`M4 ${y}H338`} stroke="#29342D" strokeDasharray="3 4" />)}
              <Path d={`${chartPath}V98H17Z`} fill="url(#historyFill)" />
              <Path d={chartPath} stroke="#ADEB47" strokeWidth={2.5} fill="none" />
              {chartPoints.map(({ x, y }, index) => (
                <Fragment key={weeks[index].label}>
                  <Circle cx={x} cy={y} r={3.5} stroke="#ADEB47" strokeWidth={2} fill="#0E1911" />
                  {chartValues[index] > 0 && <SvgText x={x} y={y - 10} textAnchor="middle" fill="#F3F8F2" fontSize={10}>{chartValues[index]}</SvgText>}
                  <SvgText x={x} y={118} textAnchor="middle" fill={weeks[index].current ? '#ADEB47' : '#A0AEA2'} fontSize={10}>{weeks[index].label}</SvgText>
                </Fragment>
              ))}
            </Svg>
          </ObsidianCard>

          <View style={styles.insightRow}>
            <ObsidianCard style={styles.insightCard} contentStyle={styles.card}>
              <Text style={styles.eyebrow}>CAŁA HISTORIA</Text>
              <Text style={styles.cardTitle}>{sessions.length} {workoutCountForm(sessions.length)}</Text>
              <Text style={styles.cardSubtitle}>{Math.floor(totalMinutes / 60)} h {totalMinutes % 60} min w ruchu</Text>
            </ObsidianCard>
            <ObsidianCard style={styles.insightCard} contentStyle={styles.card}>
              <Text style={styles.eyebrow}>OSTATNIE 7 DNI</Text>
              <Text style={styles.cardTitle}>{lastSevenDaysCount} {workoutCountForm(lastSevenDaysCount)}</Text>
            </ObsidianCard>
          </View>
          <ObsidianCard radius={24} contentStyle={styles.card}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: musclesOpen }} onPress={() => setMusclesOpen(!musclesOpen)} style={styles.cardHeader}>
              <View>
                <Text style={styles.cardTitle}>Partie mięśniowe</Text>
                <Text style={styles.cardSubtitle}>W tym tygodniu · {setsLabel(areaSets.reduce((total, area) => total + area.sets, 0))}</Text>
              </View>
              <Text style={styles.calendarAccent}>{musclesOpen ? '⌄' : '›'}</Text>
            </Pressable>
            {musclesOpen && <View>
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
            {neglectedText ? <Text style={styles.warning}>{neglectedText}</Text> : null}</View>}
          </ObsidianCard>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  monthControls: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#111710',
    borderColor: '#30402A', borderWidth: 1, borderRadius: 13,
  },
  monthControl: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  monthPressed: { backgroundColor: '#263C1B' },
  monthDivider: { position: 'absolute', left: 44, height: 16, width: 1, backgroundColor: '#35432F' },
  calendarAccent: { color: '#B5EC56' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 1, marginTop: 12 },
  weekday: { width: '14.2857%', textAlign: 'center', color: '#A1AEA2', fontSize: 11, marginBottom: 4 },
  dayCell: { width: '14.2857%', alignItems: 'center' },
  dayButton: { width: '100%', height: 42, justifyContent: 'center', alignItems: 'center' },
  dayPressed: { opacity: 0.7, transform: [{ scale: 0.95 }] },
  dayFlame: { position: 'absolute', top: 0 },
  dayText: { color: '#E4EBE5', fontSize: 13, lineHeight: 16, fontWeight: '700', includeFontPadding: false },
  dayTextSelected: { color: '#BEF264', fontWeight: '900' },
  dayTextTrained: { color: '#10280A', fontSize: 12, fontWeight: '900', letterSpacing: -0.4, transform: [{ translateY: 1 }] },
  dayIndicator: { position: 'absolute', bottom: 1, height: 3, width: 18, borderRadius: 2, backgroundColor: '#BEF264' },
  dayResults: { borderTopWidth: 1, borderTopColor: '#2D422B', paddingTop: 13, marginTop: 14, gap: 9 },
  insightRow: { flexDirection: 'row', gap: 9 },
  insightCard: { flex: 1 },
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

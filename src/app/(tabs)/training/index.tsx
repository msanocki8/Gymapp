import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_BOTTOM_BAR_CONTENT_HEIGHT } from '@/components/app-bottom-bar';
import { AppSidePanel } from '@/components/app-side-panel';
import { weekThemeArtworkScript } from '@/components/summit/week-theme-art';
import { DEFAULT_WEEK_THEME, isWeekTheme, WEEK_THEMES } from '@/lib/week-theme';
import { summitDocument } from '@/components/summit/document';
import { SummitFrame } from '@/components/summit/frame';
import { summitSnapshot } from '@/components/summit/snapshot';
import { workoutIslandTopInset } from '@/components/workout-dynamic-island';
import { useAuth } from '@/hooks/use-auth';
import { useDietDay } from '@/hooks/use-diet';
import { useGymApp } from '@/hooks/use-gym-app';
import { activeWorkout, useActiveWorkout } from '@/lib/active-workout-store';
import { deviceStorage } from '@/lib/supabase';
import { toLocalDateKey } from '@/lib/nutrition';

export default function TrainingHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const stage = useRef(1);
  const selectedPlan = useRef<string | null>(null);
  const selectedLift = useRef<string | null>(null);
  const [html, setHtml] = useState<string>();
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const { weeklyWorkoutGoal, user, setWeekTheme } = useAuth();
  const storedTheme: unknown = user?.user_metadata.week_theme;
  const weekTheme = isWeekTheme(storedTheme) ? storedTheme : DEFAULT_WEEK_THEME;
  const savingTheme = useRef(false);
  const { plans, plansLoading, plansError, reloadPlans, sessions, reloadSessions } = useGymApp();
  const { entries, targets, reload: reloadDiet } = useDietDay(toLocalDateKey(now));
  const waterKey = user?.id ? 'gym.water.' + user.id + '.' + toLocalDateKey(now) : null;
  const water = useRef(0);
  const [waterReady, setWaterReady] = useState<string | null>(null);
  useEffect(() => {
    if (!waterKey) return;
    let cancelled = false;
    void deviceStorage.getItem(waterKey).catch(() => null).then((value) => {
      if (cancelled) return;
      water.current = Math.max(0, Number(value) || 0);
      setWaterReady(waterKey);
    });
    return () => { cancelled = true; };
  }, [waterKey]);
  const showIsland = useActiveWorkout((state) => state.isActive && state.isMinimized);
  const top = showIsland ? workoutIslandTopInset(insets.top) : insets.top;
  useFocusEffect(useCallback(() => {
    setNow(new Date());
    void reloadPlans();
    void reloadSessions();
    void reloadDiet();
  }, [reloadPlans, reloadSessions, reloadDiet]));

  const snapshot = useMemo(() => summitSnapshot({
    now, plans, sessions, entries,
    targets: targets ? [targets.kcal, targets.protein, targets.fat, targets.carbs] : null,
    goal: weeklyWorkoutGoal, top, bottom: insets.bottom,
  }), [now, plans, sessions, entries, targets, weeklyWorkoutGoal, top, insets.bottom]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const payload = JSON.stringify({ ...snapshot, weekTheme, weekThemes: WEEK_THEMES, barHeight: APP_BOTTOM_BAR_CONTENT_HEIGHT, stage: stage.current, planId: selectedPlan.current, liftKey: selectedLift.current, water: waterReady === waterKey ? water.current : 0 }).replace(/</g, '\\u003c');
      setHtml(summitDocument.replace('__GYM_WEEK_ART__', () => weekThemeArtworkScript).replace('__GYM_SNAPSHOT_JSON__', () => payload));
    });
    return () => cancelAnimationFrame(frame);
  }, [snapshot, waterKey, waterReady, weekTheme]);

  const onMessage = useCallback((message: string) => {
    let command: { type?: string; value?: unknown } | null;
    try {
      command = JSON.parse(message);
    } catch {
      return;
    }
    if (!command) return;
    if (command.type === 'stage' && (command.value === 0 || command.value === 1 || command.value === 2)) {
      stage.current = command.value;
    }
    if (command.type === 'water' && typeof command.value === 'number' && Number.isInteger(command.value) && command.value >= 0 && command.value <= 100) {
      water.current = command.value;
      if (waterKey) void deviceStorage.setItem(waterKey, String(command.value)).catch(console.warn);
    }
    if (command.type === 'weekTheme' && isWeekTheme(command.value) && !savingTheme.current) {
      savingTheme.current = true;
      void setWeekTheme(command.value)
        .catch(() => {
          if (Platform.OS === 'web') window.alert('Nie udało się zapisać motywu. Spróbuj ponownie.');
          else Alert.alert('Nie udało się zapisać motywu', 'Spróbuj ponownie.');
        })
        .finally(() => { savingTheme.current = false; });
    }
    if (command.type === 'menu') setMenu(true);
    if (command.type === 'plan' && typeof command.value === 'string') selectedPlan.current = command.value;
    if (command.type === 'lift' && typeof command.value === 'string') selectedLift.current = command.value;
    if (command.type === 'start') {
      const plan = plans.find((item) => item.id === command.value);
      const current = activeWorkout.getState();
      if (current.isActive) {
        const resume = () => {
          activeWorkout.restore();
          if (current.isQuickStart) router.push({ pathname: '/workout-session', params: { quick: '1' } });
          else if (current.planId) router.push({ pathname: '/workout-session', params: { planId: current.planId } });
        };
        if (plan?.id === current.planId) resume();
        else if (Platform.OS === 'web') {
          if (window.confirm('Trening już trwa. Wrócić do aktywnej sesji?')) resume();
        } else {
          Alert.alert('Trening już trwa', 'Możesz wrócić do aktywnej sesji.', [
            { text: 'Anuluj', style: 'cancel' },
            { text: 'Wróć do sesji', onPress: resume },
          ]);
        }
      } else if (plan) {
        router.push({ pathname: '/workout-session', params: { planId: plan.id } });
      } else if (command.value === null && plans.length === 0) {
        router.push('/workout-flow');
      }
    }
    if (command.type === 'history') {
      if (typeof command.value === 'string' && sessions.some((session) => session.id === command.value)) {
        router.push({ pathname: '/(tabs)/history', params: { sessionId: command.value } });
      } else if (command.value === null) {
        router.navigate('/(tabs)/history');
      }
    }
    if (command.type === 'calendar') {
      const day = typeof command.value === 'string' && snapshot.week.some((item) => item.key === command.value)
        ? command.value : undefined;
      router.push(day ? { pathname: '/history-calendar', params: { day } } : '/history-calendar');
    }
    if (command.type === 'diet') router.navigate('/(tabs)/diet');
    if (command.type === 'addFood') router.push({ pathname: '/diet-add', params: {
      date: toLocalDateKey(now), mode: 'search',
    } });
  }, [now, plans, router, sessions, snapshot.week, waterKey, setWeekTheme]);

  return (
    <View style={{ flex: 1, backgroundColor: '#070907' }}>
      {html && <SummitFrame html={html} onMessage={onMessage} />}
      <AppSidePanel
        visible={menu}
        onClose={() => setMenu(false)}
        onAiCoachPress={() => router.push('/ai-coach')}
        onHistoryPress={() => router.navigate('/(tabs)/history')}
        onAccountPress={() => router.navigate('/(tabs)/account')}
        plans={plans}
        plansLoading={plansLoading}
        plansError={plansError}
      />
    </View>
  );
}

import { useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent, ViewStyle } from 'react-native';
import { useEffect, useState } from 'react';
import { useCustomExercises } from '@/lib/custom-exercise-store';
import type { PropsWithChildren } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilledPlayIcon } from '@/components/filled-play-icon';

import { APP_BOTTOM_BAR_CONTENT_HEIGHT, AppBottomBar } from '@/components/app-bottom-bar';
import { AppSidePanel } from '@/components/app-side-panel';
import { ObsidianCard } from '@/components/obsidian-card';
import { WorkoutWeek } from '@/components/summit/workout-week';
import { useGymApp } from '@/hooks/use-gym-app';
import type { WorkoutPlan } from '@/hooks/use-gym-app';
import { getPlanMuscleBars } from '@/lib/plan-muscles';
import { dayKey, startOfWeek } from '@/lib/training-calendar';
import { WorkoutScreen, workoutColors, workoutStyles } from '@/components/workout-ui';

type CrossPlatformShadowStyle = ViewStyle & { boxShadow?: string };

const orbitShadow: CrossPlatformShadowStyle = Platform.OS === 'web'
  ? { boxShadow: '0 10px 24px rgba(0, 0, 0, 0.55), 0 0 18px rgba(163, 230, 53, 0.12)' }
  : {
      shadowColor: '#000000',
      shadowOpacity: 0.5,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 10 },
      elevation: 6,
    };

const normalizeName = (name: string) => name.trim().toLocaleLowerCase('pl-PL');

function exerciseCountLabel(count: number) {
  if (count === 1) return '1 ćwiczenie';
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  return `${count} ${lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14) ? 'ćwiczenia' : 'ćwiczeń'}`;
}

const ORBIT_DURATION_MS = 4000;
const ORBIT_BAND = ['rgba(163,230,53,0)', 'rgba(163,230,53,0)', 'rgba(163,230,53,0.6)', '#E8FFAA', 'rgba(163,230,53,0.6)', 'rgba(163,230,53,0)', 'rgba(163,230,53,0)'] as const;
const ORBIT_STOPS = [0, 0.38, 0.46, 0.5, 0.54, 0.62, 1] as const;

// A bright stripe through the card's centre spins behind the card; it always crosses the edge at two
// opposite points, so the border glows in two places and stays dark in the other two.
function OrbitCard({ children, contentStyle }: PropsWithChildren<{ contentStyle?: ViewStyle }>) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(35);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (reducedMotion) return;
    rotation.set(35);
    rotation.set(withRepeat(withTiming(395, { duration: ORBIT_DURATION_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(rotation);
  }, [reducedMotion, rotation]);

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));
  const diagonal = Math.ceil(Math.hypot(size.width, size.height)) + 8;

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
      }}
      style={[styles.orbit, orbitShadow]}>
      {size.width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              height: diagonal,
              left: (size.width - diagonal) / 2,
              position: 'absolute',
              top: (size.height - diagonal) / 2,
              width: diagonal,
            },
            spinStyle,
          ]}>
          <LinearGradient
            colors={ORBIT_BAND}
            locations={ORBIT_STOPS}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
      <View pointerEvents="none" style={styles.orbitBase} />
      <LinearGradient colors={['#121412', '#060706']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.orbitInner}>
        <View style={contentStyle}>{children}</View>
      </LinearGradient>
    </View>
  );
}

const SPLIT_COLORS = ['#A3E635', '#4ADE80', '#2F7D46'] as const;

function PlanRow({
  suggested,
  plan,
  menuOpen,
  deleting,
  onStart,
  onToggleMenu,
  onEdit,
  onDelete,
}: {
  suggested: boolean;
  plan: WorkoutPlan;
  menuOpen: boolean;
  deleting: boolean;
  onStart: () => void;
  onToggleMenu: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const bars = getPlanMuscleBars(plan);
  const total = bars.reduce((sum, bar) => sum + bar.share, 0);
  const split = bars.map((bar, index) => ({
    key: bar.key,
    label: bar.label,
    percent: total > 0 ? Math.round((bar.share / total) * 100) : 0,
    color: SPLIT_COLORS[index] ?? SPLIT_COLORS[SPLIT_COLORS.length - 1],
  }));

  return (
    <ObsidianCard highlighted={suggested}>
      <View style={styles.rowContent}>
        <View style={styles.rowTop}>
          <View style={styles.rowCopy}>
            {suggested ? <Text style={styles.pageEyebrow}>PROPONOWANY</Text> : null}
            <Text numberOfLines={2} style={styles.rowTitle}>{plan.name}</Text>
            <Text numberOfLines={1} style={styles.rowMeta}>{plan.duration} min · {exerciseCountLabel(plan.exercises.length)}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rozpocznij trening: ${plan.name}`}
            onPress={onStart}
            style={({ pressed }) => [styles.playButton, pressed && styles.pressed]}>
            <LinearGradient colors={['#22C55E', '#A3E635']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.playFill}>
              <FilledPlayIcon size={14} color="#06210D" />
              <Text style={styles.playLabel}>Start</Text>
            </LinearGradient>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Więcej opcji planu ${plan.name}`}
            accessibilityState={{ expanded: menuOpen }}
            onPress={onToggleMenu}
            style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}>
            <Text style={styles.moreText}>⋮</Text>
          </Pressable>
        </View>
        {split.length > 0 ? (
          <View style={styles.splitStrip}>
            {split.map((part) => (
              <View key={part.key} style={[styles.splitSegment, { flex: Math.max(1, part.percent), backgroundColor: part.color }]} />
            ))}
          </View>
        ) : null}
        {split.length > 0 ? (
          <View style={styles.pills} accessible accessibilityLabel={`Mięśnie: ${split.map((part) => `${part.label} ${part.percent}%`).join(', ')}`}>
            {split.map((part) => (
              <View key={part.key} style={styles.pill}>
                <View style={[styles.pillDot, { backgroundColor: part.color }]} />
                <Text style={styles.pillLabel}>
                  {part.label} <Text style={styles.pillPercent}>{part.percent}%</Text>
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.noMuscles}>Brak przypisanych mięśni dla ćwiczeń z tego planu.</Text>
        )}
        {menuOpen ? (
          <View style={styles.menuRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edytuj plan ${plan.name}`}
              onPress={onEdit}
              style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}>
              <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' }} size={14} tintColor="#D1D9D3" />
              <Text style={styles.menuText}>Edytuj</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Usuń plan ${plan.name}`}
              accessibilityState={{ disabled: deleting }}
              disabled={deleting}
              onPress={onDelete}
              style={({ pressed }) => [styles.menuButton, styles.menuDelete, pressed && styles.pressed]}>
              {deleting ? (
                <ActivityIndicator color="#FCA5A5" size="small" />
              ) : (
                <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={14} tintColor="#FCA5A5" />
              )}
              <Text style={[styles.menuText, styles.menuDeleteText]}>Usuń</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ObsidianCard>
  );
}

export function WorkoutFlow() {
  const router = useRouter();
  const {
    plans,
    plansLoading,
    plansError,
    reloadPlans,
    deletePlan,
    sessions,
    sessionsLoading,
    sessionsError,
  } = useGymApp();
  const insets = useSafeAreaInsets();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isWorkoutModePickerOpen, setIsWorkoutModePickerOpen] = useState(false);
  const [openPlanMenuId, setOpenPlanMenuId] = useState<string | null>(null);
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const confirmDeletePlan = (plan: WorkoutPlan) => {
    const message = `Czy na pewno chcesz usunąć plan „${plan.name}”?`;
    const onConfirm = () => {
      setDeletingPlanId(plan.id);
      setDeleteError(null);
      void deletePlan(plan.id)
        .catch((error: unknown) => {
          setDeleteError(error instanceof Error ? error.message : 'Nie udało się usunąć planu.');
        })
        .finally(() => setDeletingPlanId(null));
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) onConfirm();
      return;
    }

    Alert.alert('Usunąć plan?', message, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Usuń', style: 'destructive', onPress: onConfirm },
    ]);
  };

  const startPlan = (plan: WorkoutPlan) => {
    router.push({ pathname: '/workout-session', params: { planId: plan.id } });
  };
  const startQuickGymWorkout = () => {
    setIsWorkoutModePickerOpen(false);
    router.push({ pathname: '/workout-session', params: { quick: '1' } });
  };

  const today = new Date();
  const monday = startOfWeek(today);
  const endOfWeek = new Date(monday);
  endOfWeek.setDate(endOfWeek.getDate() + 7);
  const sessionsThisWeek = sessions.filter((session) =>
    session.completedAt >= monday.getTime() && session.completedAt < endOfWeek.getTime()
  );
  const completedPlanNamesThisWeek = new Set(sessionsThisWeek.map((session) => normalizeName(session.name)));
  const nextPlan = plans.find((plan) => !completedPlanNamesThisWeek.has(normalizeName(plan.name)));
  useCustomExercises();
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const nextDate = new Date(date);
    nextDate.setDate(date.getDate() + 1);
    return {
      key: dayKey(date),
      label: date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' }),
      today: date.toDateString() === today.toDateString(),
      done: sessionsThisWeek.some((session) =>
        session.completedAt >= date.getTime() && session.completedAt < nextDate.getTime()
      ),
    };
  });
  const dataReady = !plansLoading && !plansError && !sessionsLoading && !sessionsError;

  return (
    <WorkoutScreen maxWidth={820} edges={['top']}>
      <View style={styles.screenContent}>
        <ScrollView
          style={workoutStyles.page}
          contentContainerStyle={[
            styles.pageContent,
            { paddingBottom: APP_BOTTOM_BAR_CONTENT_HEIGHT + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}>
          <View className="w-full min-w-0 self-center" style={styles.page}>
            <View style={styles.pageHeader}>
              <View style={styles.pageHeaderCopy}>
                <Text style={styles.pageEyebrow}>CZAS NA RUCH</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={styles.pageTitle}>Wybierz trening</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Otwórz menu"
                onPress={() => setIsMenuOpen(true)}
                style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}>
                <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }} size={17} tintColor="#A3E635" />
              </Pressable>
            </View>

            <WorkoutWeek week={weekDays} done={sessionsThisWeek.length} />
            {sessionsError ? (
              <Text accessibilityRole="alert" style={styles.weekError}>
                Nie udało się pobrać postępów treningowych.
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Szybki start: wybierz tryb treningu"
                onPress={() => setIsWorkoutModePickerOpen(true)}
                style={({ pressed }) => [styles.quickButton, pressed && styles.pressed]}>
                <OrbitCard contentStyle={styles.quickCard}>
                  <LinearGradient colors={['#22C55E', '#A3E635']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickIcon}>
                    <SymbolView name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={20} tintColor="#06210D" />
                  </LinearGradient>
                  <View style={styles.quickCopy}>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={styles.quickTitle}>Szybki start</Text>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={styles.quickSubtitle}>Trening bez planu</Text>
                  </View>
                </OrbitCard>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push('/timer/setup')}
                style={({ pressed }) => [styles.timerButton, pressed && styles.pressed]}>
                <LinearGradient colors={['#24C85C', '#ACEB34']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.3 }} style={styles.timerFill}>
                  <SymbolView name={{ ios: 'timer', android: 'timer', web: 'timer' }} size={20} tintColor="#061507" />
                  <Text style={styles.timerLabel}>Timer</Text>
                </LinearGradient>
              </Pressable>
            </View>

            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionTitle}>Zapisane treningi</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Utwórz nowy plan"
                onPress={() => router.push('/create-workout')}
                style={({ pressed }) => [styles.newButton, pressed && styles.pressed]}>
                <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={13} tintColor="#BEF264" />
                <Text style={styles.newButtonText}>Nowy</Text>
              </Pressable>
            </View>

            {plansLoading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={workoutColors.neon} size="small" />
                <Text style={styles.loadingText}>Pobieranie zapisanych planów…</Text>
              </View>
            ) : null}

            {plansError ? (
              <ObsidianCard contentStyle={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>{plansError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void reloadPlans(); }}
                  style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}>
                  <Text style={styles.retryText}>Spróbuj ponownie</Text>
                </Pressable>
              </ObsidianCard>
            ) : null}

            {deleteError ? (
              <Text accessibilityRole="alert" style={styles.errorText}>{deleteError}</Text>
            ) : null}

            {plans.length > 0 ? (
              <View style={styles.list}>
                {plans.map((plan, index) => (
                  <Animated.View key={plan.id} entering={FadeInDown.delay(50 + index * 70).springify().damping(16)}>
                  <PlanRow
                    key={plan.id}
                    suggested={dataReady && nextPlan?.id === plan.id}
                    plan={plan}
                    menuOpen={openPlanMenuId === plan.id}
                    deleting={deletingPlanId === plan.id}
                    onStart={() => startPlan(plan)}
                    onToggleMenu={() => setOpenPlanMenuId((current) => (current === plan.id ? null : plan.id))}
                    onEdit={() => {
                      setOpenPlanMenuId(null);
                      router.push({ pathname: '/create-workout', params: { planId: plan.id } });
                    }}
                    onDelete={() => confirmDeletePlan(plan)}
                  />
                  </Animated.View>
                ))}
              </View>
            ) : !plansLoading && !plansError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Stwórz własny plan"
                onPress={() => router.push('/create-workout')}
                style={({ pressed }) => pressed && styles.pressed}>
                <ObsidianCard contentStyle={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Nie masz jeszcze planu</Text>
                  <Text style={styles.emptyText}>Utwórz własną rozpiskę — pojawi się tutaj razem z mięśniami, które trenuje.</Text>
                </ObsidianCard>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </View>
      <AppBottomBar
        activeTab={null}
        startActive
        bottomInset={insets.bottom}
        onNavigate={(tab) => {
          if (tab === 'training') router.replace('/(tabs)/training');
          if (tab === 'history') router.replace('/(tabs)/history');
          if (tab === 'diet') router.replace('/(tabs)/diet');
          if (tab === 'account') router.replace('/(tabs)/account');
        }}
        onStart={() => undefined}
        onAiCoach={() => router.push('/ai-coach')}
      />
      <AppSidePanel
        visible={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onAiCoachPress={() => router.push('/ai-coach')}
        onHistoryPress={() => router.push('/(tabs)/history')}
        onAccountPress={() => router.push('/(tabs)/account')}
        plans={plans}
        plansLoading={plansLoading}
        plansError={plansError}
      />
      <Modal
        visible={isWorkoutModePickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsWorkoutModePickerOpen(false)}
        statusBarTranslucent>
        <View style={styles.modePickerOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zamknij wybór trybu treningu"
            onPress={() => setIsWorkoutModePickerOpen(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.modePickerSheet,
              { paddingBottom: Math.max(insets.bottom, 18) },
            ]}>
            <View style={styles.modePickerHeader}>
              <View style={styles.modePickerHeading}>
                <Text style={styles.modePickerEyebrow}>SZYBKI START</Text>
                <Text style={styles.modePickerTitle}>Wybierz tryb</Text>
                <Text style={styles.modePickerSubtitle}>Jak chcesz dziś potrenować?</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zamknij wybór trybu treningu"
                onPress={() => setIsWorkoutModePickerOpen(false)}
                style={({ pressed }) => [styles.modePickerClose, pressed && styles.pressed]}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={15} tintColor="#E8F0E7" />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Siłownia"
              accessibilityHint="Otwiera wybór ćwiczeń do szybkiego treningu siłowego"
              onPress={startQuickGymWorkout}
              style={({ pressed }) => [styles.modeOption, styles.modeOptionActive, pressed && styles.pressed]}>
              <View style={[styles.modeOptionIcon, styles.modeOptionIconActive]}>
                <SymbolView
                  name={{ ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }}
                  size={20}
                  tintColor="#A3E635"
                />
              </View>
              <View style={styles.modeOptionCopy}>
                <Text style={styles.modeOptionTitle}>Siłownia</Text>
                <Text style={styles.modeOptionDescription}>Wybierz ćwiczenia i rozpocznij trening siłowy.</Text>
              </View>
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={15} tintColor="#A3E635" />
            </Pressable>

            <View
              accessible
              accessibilityLabel="Spacer lub rower. Tryb dostępny wkrótce."
              accessibilityState={{ disabled: true }}
              style={[styles.modeOption, styles.modeOptionDisabled]}>
              <View style={styles.modeOptionIcon}>
                <SymbolView
                  name={{ ios: 'bicycle', android: 'directions_bike', web: 'directions_bike' }}
                  size={20}
                  tintColor="#93A094"
                />
              </View>
              <View style={styles.modeOptionCopy}>
                <Text style={styles.modeOptionTitle}>Spacer / Rower</Text>
                <Text style={styles.modeOptionDescription}>Lekka aktywność cardio — wkrótce.</Text>
              </View>
              <Text style={styles.modeOptionBadge}>WKRÓTCE</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sporty z timerem i sporty walki"
              accessibilityHint="Otwiera konfigurację timera interwałowego"
              onPress={() => {
                setIsWorkoutModePickerOpen(false);
                router.push('/timer/setup');
              }}
              style={({ pressed }) => [styles.modeOption, styles.modeOptionActive, pressed && styles.pressed]}>
              <View style={[styles.modeOptionIcon, styles.modeOptionIconActive]}>
                <SymbolView
                  name={{ ios: 'timer', android: 'sports_martial_arts', web: 'sports_martial_arts' }}
                  size={20}
                  tintColor="#A3E635"
                />
              </View>
              <View style={styles.modeOptionCopy}>
                <Text style={styles.modeOptionTitle}>Sporty z timerem / walki</Text>
                <Text style={styles.modeOptionDescription}>Skonfiguruj rundy, czas pracy i przerwy.</Text>
              </View>
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={15} tintColor="#A3E635" />
            </Pressable>
          </View>
        </View>
      </Modal>
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    flex: 1,
  },
  pageContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  page: {
    alignSelf: 'center',
    gap: 12,
    maxWidth: 560,
    width: '100%',
  },
  pageHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 4,
    minHeight: 50,
  },
  pageHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  pageEyebrow: {
    color: '#A3E635',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 3,
  },
  pageTitle: {
    color: workoutColors.text,
    fontSize: 33,
    fontWeight: '900',
    letterSpacing: -1.1,
  },
  headerIconButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(4,8,6,0.6)',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  weekError: {
    color: '#fca5a5',
    flexBasis: '100%',
    fontSize: 11,
    lineHeight: 15,
  },
  orbit: {
    borderRadius: 22,
    overflow: 'hidden',
    padding: 2.5,
  },
  orbitBase: {
    ...StyleSheet.absoluteFill,
    borderColor: 'rgba(163,230,53,0.18)',
    borderRadius: 22,
    borderWidth: 1,
  },
  orbitInner: {
    borderRadius: 19.5,
    overflow: 'hidden',
  },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 5 },
  quickButton: { flex: 1.8 },
  timerButton: { flex: 1, borderRadius: 20, backgroundColor: '#247925', paddingBottom: 3 },
  timerFill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 20 },
  timerLabel: { color: '#061507', fontSize: 17, fontWeight: '900' },
  quickCard: { alignItems: 'center', flexDirection: 'row', gap: 10, minHeight: 60, paddingHorizontal: 12 },
  quickIcon: { alignItems: 'center', borderRadius: 13, height: 38, justifyContent: 'center', width: 38 },
  quickCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  quickTitle: {
    color: workoutColors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  quickSubtitle: {
    color: '#8A948C',
    fontSize: 12.5,
  },
  modePickerOverlay: {
    backgroundColor: 'rgba(0,0,0,0.72)',
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
  },
  modePickerSheet: {
    alignSelf: 'center',
    backgroundColor: '#0B0F0C',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 26,
    borderWidth: 1,
    gap: 11,
    maxWidth: 560,
    paddingHorizontal: 18,
    paddingTop: 20,
    width: '100%',
  },
  modePickerHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  modePickerHeading: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  modePickerEyebrow: {
    color: '#A3E635',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  modePickerTitle: {
    color: workoutColors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  modePickerSubtitle: {
    color: '#8A948C',
    fontSize: 12,
  },
  modePickerClose: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  modeOption: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.025)',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 76,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  modeOptionActive: {
    backgroundColor: 'rgba(163,230,53,0.07)',
    borderColor: 'rgba(163,230,53,0.35)',
  },
  modeOptionDisabled: {
    opacity: 0.7,
  },
  modeOptionIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 15,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  modeOptionIconActive: {
    backgroundColor: 'rgba(163,230,53,0.1)',
    borderColor: 'rgba(163,230,53,0.2)',
  },
  modeOptionCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  modeOptionTitle: {
    color: workoutColors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  modeOptionDescription: {
    color: '#9AA69F',
    fontSize: 11,
    lineHeight: 15,
  },
  modeOptionBadge: {
    color: '#A3E635',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sectionHeader: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    marginTop: 10,
  },
  sectionCopy: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    color: workoutColors.text,
    fontSize: 19,
    fontWeight: '900',
  },
  newButton: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(163,230,53,0.4)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    height: 40,
    paddingHorizontal: 14,
  },
  newButtonText: {
    color: '#BEF264',
    fontSize: 13,
    fontWeight: '800',
  },
  list: {
    gap: 10,
  },
  splitStrip: { flexDirection: 'row', gap: 4, height: 15, marginTop: 16, borderRadius: 9, overflow: 'hidden' },
  splitSegment: { height: '100%', borderRadius: 4 },
  rowContent: {
    paddingBottom: 17,
    paddingLeft: 16,
    paddingRight: 12,
    paddingTop: 13,
  },
  rowTop: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    color: workoutColors.text,
    fontSize: 24,
    fontWeight: '900',
  },
  rowMeta: {
    color: '#7F8983',
    fontSize: 12,
    marginTop: 2,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 12 },
  pill: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  pillDot: { borderRadius: 2, height: 8, width: 8 },
  pillLabel: { color: '#C9D1CB', fontSize: 12, fontWeight: '600' },
  pillPercent: { color: '#F3F8F2', fontSize: 14, fontWeight: '900' },
  noMuscles: {
    color: '#7F8983',
    fontSize: 11.5,
    marginTop: 8,
  },
  playButton: { borderRadius: 13, backgroundColor: '#28762B', paddingBottom: 3 },
  playFill: { alignItems: 'center', flexDirection: 'row', gap: 5, paddingHorizontal: 13, height: 38, borderRadius: 13, justifyContent: 'center' },
  playLabel: { fontWeight: '900', fontSize: 14, color: '#061507' },
  moreButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 32,
  },
  moreText: {
    color: '#7F8983',
    fontSize: 18,
    fontWeight: '700',
  },
  menuRow: {
    borderTopColor: 'rgba(255,255,255,0.07)',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
  },
  menuButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    height: 44,
    justifyContent: 'center',
  },
  menuDelete: {
    backgroundColor: 'rgba(248,113,113,0.08)',
    borderColor: 'rgba(248,113,113,0.35)',
  },
  menuText: {
    color: '#D1D9D3',
    fontSize: 13,
    fontWeight: '800',
  },
  menuDeleteText: {
    color: '#FCA5A5',
  },
  loadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  loadingText: {
    color: workoutColors.muted,
    fontSize: 12,
  },
  errorCard: {
    gap: 10,
    padding: 16,
  },
  errorText: {
    color: '#fecaca',
    fontSize: 12,
    lineHeight: 18,
  },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  retryText: {
    color: workoutColors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  emptyCard: {
    gap: 6,
    padding: 18,
  },
  emptyTitle: {
    color: workoutColors.text,
    fontSize: 17,
    fontWeight: '900',
  },
  emptyText: {
    color: workoutColors.muted,
    fontSize: 12.5,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
});

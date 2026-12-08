/**
 * Nowy plan / edycja planu – wzór: podglad-plan-i-cwiczenia.html
 * (pusty stan: wersja 3 „poświata”, serie: wersja D „wiersze jak w Hevy” + klawiatura apki).
 * Dane planu bez zmian: WorkoutPlan.exerciseConfigs[].sets[] = { weight, reps, previous } – każda seria osobno.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { ExerciseDetailModal } from '@/components/exercise-detail-modal';
import { ExercisePickerModal } from '@/components/exercise-picker-modal';
import { ObsidianCard } from '@/components/obsidian-card';
import { PlanSetKeypad, toDisplay } from '@/components/plan-set-keypad';
import type { KeypadField, KeypadTarget } from '@/components/plan-set-keypad';
import { WorkoutHeader, WorkoutScreen, workoutColors } from '@/components/workout-ui';
import { Exercise, exerciseLibrary } from '@/constants/exercise-library';
import { WorkoutExerciseConfig, WorkoutPlan, useGymApp } from '@/hooks/use-gym-app';
import { trackingLabelsFor, useCustomExercises } from '@/lib/custom-exercise-store';
import { getPlanMuscleBars } from '@/lib/plan-muscles';

const DEFAULT_SET_COUNT = 3;
const MAX_SET_COUNT = 12;
const QUICK_NAMES = ['Push', 'Pull', 'Nogi', 'Góra', 'Dół', 'FBW'] as const;
const SPLIT_COLORS = ['#A3E635', '#4ADE80', '#2F7D46'] as const;
const LIME = '#A3E635';
const GREEN = '#22C55E';
const SUB = '#9AA59E';
const MUTE = '#5F6A63';
const DELETE_WIDTH = 78;

type ActiveCell = { exerciseIndex: number; setIndex: number; field: KeypadField };
type PlanScrollGesture = ReturnType<typeof Gesture.Native>;

/** Czas planu: seria + przerwa ≈ 2,5 min, do tego 5 min rozgrzewki; zaokrąglone do 5 min. */
function estimatePlanMinutes(totalSets: number) {
  if (totalSets <= 0) return 0;
  return Math.max(10, Math.round((totalSets * 2.5 + 5) / 5) * 5);
}

function exerciseCountLabel(count: number) {
  if (count === 1) return '1 ćwiczenie';
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return `${count} ${lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'ćwiczenia' : 'ćwiczeń'}`;
}

export default function CreateWorkoutScreen() {
  const { planId } = useLocalSearchParams<{ planId?: string }>();
  const { plans, plansLoading, plansError, reloadPlans } = useGymApp();
  const existingPlan = plans.find((plan) => plan.id === planId);

  if (planId && plansLoading) {
    return (
      <WorkoutScreen>
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator color={workoutColors.neon} />
          <Text className="text-sm text-white/60">Wczytywanie Twojego planu…</Text>
        </View>
      </WorkoutScreen>
    );
  }

  if (planId && plansError && !existingPlan) {
    return (
      <WorkoutScreen>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-base font-bold text-white">Nie udało się wczytać planu.</Text>
          <Text className="mt-2 text-center text-sm leading-5 text-white/55">{plansError}</Text>
          <Pressable onPress={() => { void reloadPlans(); }} className="mt-5 rounded-2xl bg-neon px-5 py-3">
            <Text className="font-bold text-[#07110A]">Spróbuj ponownie</Text>
          </Pressable>
        </View>
      </WorkoutScreen>
    );
  }

  return <CreateWorkoutForm key={planId ?? 'new'} existingPlan={existingPlan} />;
}

function CreateWorkoutForm({ existingPlan }: { existingPlan?: WorkoutPlan }) {
  const router = useRouter();
  const { sessions, addPlan, updatePlan } = useGymApp();
  const { items: savedCustomExercises } = useCustomExercises();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollFrameRef = useRef<ComponentRef<typeof View>>(null);
  const activeFieldRef = useRef<ComponentRef<typeof View>>(null);
  const scrollOffset = useRef(0);
  const scrollGesture = useMemo(() => Gesture.Native(), []);
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/workout-flow');
  };

  function getPreviousPerformance(exerciseName: string, setIndex: number) {
    const previousConfig = sessions.find((session) =>
      session.exercisePerformance?.some((exercise) => exercise.name === exerciseName))
      ?.exercisePerformance?.find((exercise) => exercise.name === exerciseName);
    const previousSet = previousConfig?.sets[setIndex];
    if (!previousSet) return '—';
    const values = [previousSet.weight && `${previousSet.weight}`, previousSet.reps && `${previousSet.reps}`].filter(Boolean);
    return values.length > 0 ? values.join(' x ') : '—';
  }

  function createConfig(name: string, exerciseId?: string): WorkoutExerciseConfig {
    return {
      name,
      exerciseId,
      sets: Array.from({ length: DEFAULT_SET_COUNT }, (_, index) => ({
        weight: '',
        reps: '',
        previous: getPreviousPerformance(name, index),
      })),
    };
  }

  function normalizeConfig(config: WorkoutExerciseConfig): WorkoutExerciseConfig {
    return {
      name: config.name,
      exerciseId: config.exerciseId ?? exerciseLibrary.find((exercise) => exercise.name === config.name)?.id,
      sets: config.sets.length > 0
        ? config.sets.map((set, index) => ({
          weight: set.weight,
          reps: set.reps,
          previous: set.previous && set.previous !== '—' ? set.previous : getPreviousPerformance(config.name, index),
          ...(set.targetRir !== undefined ? { targetRir: set.targetRir } : {}),
        }))
        : [{ weight: '', reps: '', previous: getPreviousPerformance(config.name, 0) }],
    };
  }

  const [name, setName] = useState(existingPlan?.name ?? '');
  const [focus, setFocus] = useState(() => {
    if (!existingPlan || existingPlan.source === 'starter') return '';
    const derivedFocus = getPlanMuscleBars(existingPlan).map((part) => part.label).join(' · ') || 'Trening własny';
    return existingPlan.focus === derivedFocus ? '' : existingPlan.focus;
  });
  const [isFocusOpen, setFocusOpen] = useState(Boolean(focus));
  const [exerciseConfigs, setExerciseConfigs] = useState<WorkoutExerciseConfig[]>(() => {
    if (existingPlan?.exerciseConfigs) return existingPlan.exerciseConfigs.map(normalizeConfig);
    return (existingPlan?.exercises ?? []).map((exerciseName) =>
      createConfig(exerciseName, exerciseLibrary.find((exercise) => exercise.name === exerciseName)?.id));
  });
  const [isPickerVisible, setPickerVisible] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<Exercise | null>(null);
  const [recentExerciseIds, setRecentExerciseIds] = useState<string[]>([]);
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const exerciseNames = useMemo(() => exerciseConfigs.map((config) => config.name), [exerciseConfigs]);
  const totalSets = exerciseConfigs.reduce((sum, config) => sum + config.sets.length, 0);
  const minutes = estimatePlanMinutes(totalSets);
  const canSave = name.trim().length > 0 && exerciseConfigs.length > 0;

  const split = useMemo(() => {
    const configs = exerciseConfigs.map((config) => ({
      ...config,
      exerciseId: config.exerciseId ?? savedCustomExercises.find((exercise) => exercise.name === config.name)?.id,
    }));
    const bars = getPlanMuscleBars({ exercises: exerciseNames, exerciseConfigs: configs });
    const total = bars.reduce((sum, bar) => sum + bar.share, 0);
    return bars.map((bar, index) => ({
      key: bar.key,
      label: bar.label,
      percent: total > 0 ? Math.round((bar.share / total) * 100) : 0,
      color: SPLIT_COLORS[index] ?? SPLIT_COLORS[SPLIT_COLORS.length - 1],
    }));
  }, [exerciseConfigs, exerciseNames, savedCustomExercises]);

  useEffect(() => {
    if (!activeCell) return;
    const frame = requestAnimationFrame(() => {
      scrollFrameRef.current?.measureInWindow((_x, top, _width, height) => {
        activeFieldRef.current?.measureInWindow((_fieldX, y, _fieldWidth, fieldHeight) => {
          const margin = 12;
          const delta = y < top + margin
            ? y - top - margin
            : Math.max(0, y + fieldHeight - (top + height - margin));
          if (delta) scrollRef.current?.scrollTo({ y: Math.max(0, scrollOffset.current + delta), animated: false });
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeCell]);

  function addExercise(exercise: Exercise) {
    setExerciseConfigs((current) => current.some((config) => config.exerciseId
      ? config.exerciseId === exercise.id
      : config.name === exercise.name)
      ? current
      : [...current, createConfig(exercise.name, exercise.id)]);
    setRecentExerciseIds((current) => [exercise.id, ...current.filter((id) => id !== exercise.id)].slice(0, 6));
    setPickerVisible(false);
  }

  function updateConfig(index: number, update: (config: WorkoutExerciseConfig) => WorkoutExerciseConfig) {
    setExerciseConfigs((current) => current.map((config, currentIndex) => (currentIndex === index ? update(config) : config)));
  }

  function setValue(cell: ActiveCell, value: string) {
    updateConfig(cell.exerciseIndex, (config) => ({
      ...config,
      sets: config.sets.map((set, index) => (index === cell.setIndex ? { ...set, [cell.field]: value } : set)),
    }));
  }

  function addSet(exerciseIndex: number) {
    updateConfig(exerciseIndex, (config) => {
      if (config.sets.length >= MAX_SET_COUNT) return config;
      const last = config.sets[config.sets.length - 1];
      return {
        ...config,
        sets: [...config.sets, {
          weight: last?.weight ?? '',
          reps: last?.reps ?? '',
          previous: getPreviousPerformance(config.name, config.sets.length),
          ...(last?.targetRir !== undefined ? { targetRir: last.targetRir } : {}),
        }],
      };
    });
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    setActiveCell(null);
    updateConfig(exerciseIndex, (config) => config.sets.length <= 1
      ? config
      : { ...config, sets: config.sets.filter((_, index) => index !== setIndex) });
  }

  function moveExercise(index: number, direction: -1 | 1) {
    setActiveCell(null);
    setExerciseConfigs((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeExercise(index: number) {
    setActiveCell(null);
    setExerciseConfigs((current) => current.filter((_, currentIndex) => currentIndex !== index));
  }

  /** Kolejne pole: ciężar → powtórzenia → następna seria; ćwiczenia na czas mają tylko pole czasu. */
  function nextCell() {
    if (!activeCell) return;
    const config = exerciseConfigs[activeCell.exerciseIndex];
    const timed = trackingLabelsFor(config?.exerciseId).weight === null;
    if (activeCell.field === 'weight' && !timed) {
      setActiveCell({ ...activeCell, field: 'reps' });
      return;
    }
    if (config && activeCell.setIndex < config.sets.length - 1) {
      setActiveCell({ ...activeCell, setIndex: activeCell.setIndex + 1, field: timed ? 'reps' : 'weight' });
      return;
    }
    setActiveCell(null);
  }

  async function savePlan() {
    setTriedSave(true);
    setActiveCell(null);
    if (!canSave || isSaving) return;
    setSaveError(null);
    const plan = {
      name: name.trim(),
      focus: focus.trim() || split.map((part) => part.label).join(' · ') || 'Trening własny',
      duration: minutes,
      exercises: exerciseNames,
      exerciseConfigs,
      source: 'created' as const,
    };
    setIsSaving(true);
    try {
      if (existingPlan) {
        await updatePlan(existingPlan.id, plan);
      } else {
        await addPlan(plan);
      }
      router.replace('/workout-flow');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Nie udało się zapisać planu.');
    } finally {
      setIsSaving(false);
    }
  }

  if (selectedDetail && !isPickerVisible) {
    return (
      <WorkoutScreen>
        <ExerciseDetailModal exercise={selectedDetail} sessions={sessions} onClose={() => setSelectedDetail(null)} />
      </WorkoutScreen>
    );
  }

  if (isPickerVisible) {
    return (
      <WorkoutScreen>
        <ExercisePickerModal
          selectedExerciseIds={exerciseConfigs
            .map((item) => item.exerciseId ?? exerciseLibrary.find((exercise) => exercise.name === item.name)?.id)
            .filter((id): id is string => Boolean(id))}
          recentExerciseIds={recentExerciseIds}
          onClose={() => setPickerVisible(false)}
          onSelect={addExercise}
          onShowDetails={setSelectedDetail}
        />
        {selectedDetail && (
          <View style={[StyleSheet.absoluteFill, styles.detailOverlay]}>
            <ExerciseDetailModal key={selectedDetail.id} exercise={selectedDetail} sessions={sessions} onClose={() => setSelectedDetail(null)} />
          </View>
        )}
      </WorkoutScreen>
    );
  }

  const missing = [!name.trim() && 'nazwy', exerciseConfigs.length === 0 && 'ćwiczeń'].filter(Boolean);
  const activeConfig = activeCell ? exerciseConfigs[activeCell.exerciseIndex] : undefined;
  const activeLabels = trackingLabelsFor(activeConfig?.exerciseId);
  const keypadTarget: KeypadTarget | null = activeCell && activeConfig ? {
    key: `${activeCell.exerciseIndex}-${activeCell.setIndex}-${activeCell.field}`,
    exerciseName: activeConfig.name,
    setIndex: activeCell.setIndex,
    field: activeCell.field,
    label: activeCell.field === 'weight' ? activeLabels.weightKeypad : activeLabels.repsKeypad,
    unit: activeCell.field === 'weight' ? 'kg' : activeLabels.weight === null ? 's' : 'powt.',
  } : null;

  return (
    <GestureHandlerRootView style={styles.flex}>
    <WorkoutScreen>
      <WorkoutHeader eyebrow={existingPlan ? 'EDYCJA PLANU' : 'NOWY PLAN'} onBack={handleBack} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View ref={scrollFrameRef} collapsable={false} style={styles.flex}>
        <GestureDetector gesture={scrollGesture} touchAction="pan-y">
        <ScrollView
          ref={scrollRef}
          onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>{existingPlan ? 'Dopracuj swój plan' : 'Zbuduj swój plan'}</Text>

          <ObsidianCard contentStyle={styles.nameCard}>
            <Text style={styles.label}>NAZWA PLANU</Text>
            <View style={[styles.nameRow, triedSave && !name.trim() && styles.nameRowError]}>
              <TextInput
                accessibilityLabel="Nazwa planu"
                value={name}
                onChangeText={setName}
                onFocus={() => setActiveCell(null)}
                placeholder="np. Push · klatka"
                placeholderTextColor="#3D4640"
                selectionColor={LIME}
                returnKeyType="done"
                maxLength={40}
                style={styles.nameInput}
              />
              <Text style={styles.nameCount}>{`${name.length}/40`}</Text>
            </View>
            <View style={styles.quick}>
              {QUICK_NAMES.map((quick) => {
                const active = name.trim() === quick;
                return (
                  <Pressable key={quick} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setName(quick)} style={[styles.quickChip, active && styles.quickChipActive]}>
                    <Text style={[styles.quickText, active && styles.quickTextActive]}>{quick}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.splitBox}>
              <View style={styles.splitHead}>
                <Text style={styles.label}>NA CO TEN PLAN</Text>
                <Text style={styles.splitAside}>liczy się samo z ćwiczeń</Text>
              </View>
              {split.length > 0 ? (
                <>
                  <View style={styles.strip}>
                    {split.map((part) => (
                      <View key={part.key} style={[styles.stripPart, { flex: Math.max(1, part.percent), backgroundColor: part.color }]} />
                    ))}
                  </View>
                  <View style={styles.pills} accessible accessibilityLabel={`Mięśnie: ${split.map((part) => `${part.label} ${part.percent}%`).join(', ')}`}>
                    {split.map((part) => (
                      <View key={part.key} style={styles.pill}>
                        <View style={[styles.pillDot, { backgroundColor: part.color }]} />
                        <Text style={styles.pillText}>{part.label} <Text style={styles.pillPercent}>{part.percent}%</Text></Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <Text style={styles.splitEmpty}>Dodaj ćwiczenia – partie policzą się same.</Text>
              )}
            </View>

            {isFocusOpen ? (
              <TextInput
                accessibilityLabel="Notatka do planu"
                value={focus}
                onChangeText={setFocus}
                onFocus={() => setActiveCell(null)}
                placeholder="np. ciężko, 2 min przerwy"
                placeholderTextColor={MUTE}
                selectionColor={LIME}
                maxLength={64}
                multiline
                autoFocus={!focus}
                style={styles.focusInput}
              />
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setFocusOpen(true)} hitSlop={6} style={styles.focusButton}>
                <Text style={styles.focusButtonText}>+ Dodaj notatkę</Text>
              </Pressable>
            )}
          </ObsidianCard>

          <View style={styles.sectionRow}>
            <Text style={styles.sectionLabel}>ĆWICZENIA</Text>
            {exerciseConfigs.length > 0 ? <Text style={styles.sectionCount}>{exerciseCountLabel(exerciseConfigs.length)}</Text> : null}
          </View>

          {exerciseConfigs.length === 0 ? (
            <EmptyExercises onAdd={() => setPickerVisible(true)} disabled={isSaving} />
          ) : (
            <View style={styles.list}>
              {exerciseConfigs.map((config, index) => (
                <ExerciseCard
                  key={`${config.exerciseId ?? config.name}-${index}`}
                  config={config}
                  index={index}
                  isFirst={index === 0}
                  isLast={index === exerciseConfigs.length - 1}
                  activeCell={activeCell?.exerciseIndex === index ? activeCell : null}
                  activeFieldRef={activeFieldRef}
                  scrollGesture={scrollGesture}
                  onDetails={() => {
                    const exercise = exerciseLibrary.find((item) => item.id === config.exerciseId)
                      ?? exerciseLibrary.find((item) => item.name === config.name);
                    setSelectedDetail(exercise ?? {
                      id: config.exerciseId ?? `custom-detail-${index}`,
                      name: config.name,
                      category: 'Core',
                      equipment: 'Własne ćwiczenie',
                      level: 'Własne',
                      image: '',
                      description: `Własne ćwiczenie: ${config.name}.`,
                      steps: [],
                      primaryMuscles: [],
                      secondaryMuscles: [],
                    });
                  }}
                  onCell={(setIndex, field) => {
                    Keyboard.dismiss();
                    setActiveCell({ exerciseIndex: index, setIndex, field });
                  }}
                  onAddSet={() => addSet(index)}
                  onRemoveSet={(setIndex) => removeSet(index, setIndex)}
                  onMove={(direction) => moveExercise(index, direction)}
                  onRemove={() => removeExercise(index)}
                />
              ))}
              <Pressable accessibilityRole="button" onPress={() => { setActiveCell(null); setPickerVisible(true); }} disabled={isSaving} style={({ pressed }) => [styles.addMore, pressed && styles.addMorePressed]}>
                <Text style={styles.addMoreText}>＋ Dodaj ćwiczenia</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
        </GestureDetector>
        </View>

        {activeCell === null && <View style={styles.footer}>
          {exerciseConfigs.length > 0 ? (
            <View style={styles.summary}>
              <Text style={styles.summaryText}><Text style={styles.summaryStrong}>{exerciseConfigs.length}</Text> ćw.</Text>
              <Text style={styles.summaryText}><Text style={styles.summaryStrong}>{totalSets}</Text> serii</Text>
              <Text style={styles.summaryText}>ok. <Text style={styles.summaryStrong}>{minutes}</Text> min</Text>
            </View>
          ) : null}
          {saveError ? (
            <Text accessibilityRole="alert" style={[styles.need, styles.needError]}>{saveError}</Text>
          ) : missing.length ? (
            <Text style={styles.need}>Brakuje: <Text style={styles.needMissing}>{missing.join(' i ')}</Text></Text>
          ) : (
            <Text style={[styles.need, styles.needOk]}>Gotowe do zapisu</Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave || isSaving }}
            onPress={() => { void savePlan(); }}
            disabled={isSaving}
            style={({ pressed }) => [styles.ctaShadow, !canSave && styles.ctaOff, pressed && styles.ctaPressed]}>
            <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.cta}>
              {isSaving ? <ActivityIndicator color="#061006" /> : <Text style={styles.ctaText}>{existingPlan ? 'Zapisz zmiany' : 'Zapisz plan'}</Text>}
              <View pointerEvents="none" style={styles.ctaLip} />
            </LinearGradient>
          </Pressable>
        </View>}
      </KeyboardAvoidingView>

      {keypadTarget && <PlanSetKeypad
        target={keypadTarget}
        value={activeCell && activeConfig ? activeConfig.sets[activeCell.setIndex]?.[activeCell.field] ?? '' : ''}
        onChange={(value) => { if (activeCell) setValue(activeCell, value); }}
        onNext={nextCell}
        onDone={() => setActiveCell(null)}
      />}
    </WorkoutScreen>
    </GestureHandlerRootView>
  );
}

/** Pusty stan – wersja 3 „poświata”: czerń u góry, zieleń i limonkowe światło od dołu (jak karta „Zrób coś swojego”). */
function EmptyExercises({ onAdd, disabled }: { onAdd: () => void; disabled: boolean }) {
  return (
    <LinearGradient colors={['rgba(163,230,53,0.12)', 'rgba(163,230,53,0.55)']} style={styles.emptyEdge}>
      <LinearGradient colors={['#0E110F', '#0E110F', '#0A5C24']} locations={[0, 0.3, 1]} style={styles.empty}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id="createPlanEmptyGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={LIME} stopOpacity={0.4} />
                <Stop offset="1" stopColor={LIME} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={50} cy={104} rx={46} ry={30} fill="url(#createPlanEmptyGlow)" />
          </Svg>
        </View>
        <Text style={styles.emptyTitle}>Plan czeka na ćwiczenia</Text>
        <Text style={styles.emptyText}>Wybierz kilka naraz – potem ustawisz ciężar i powtórzenia każdej serii.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Dodaj ćwiczenia" onPress={onAdd} disabled={disabled} style={({ pressed }) => [styles.emptyButtonShadow, pressed && styles.ctaPressed]}>
          <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.emptyButton}>
            <Text style={styles.emptyButtonText}>＋ Dodaj ćwiczenia</Text>
            <View pointerEvents="none" style={styles.ctaLip} />
          </LinearGradient>
        </Pressable>
      </LinearGradient>
    </LinearGradient>
  );
}

function ExerciseCard({ config, index, isFirst, isLast, activeCell, activeFieldRef, scrollGesture, onDetails, onCell, onAddSet, onRemoveSet, onMove, onRemove }: {
  config: WorkoutExerciseConfig;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  activeCell: ActiveCell | null;
  activeFieldRef: Ref<ComponentRef<typeof View>>;
  scrollGesture: PlanScrollGesture;
  onDetails: () => void;
  onCell: (setIndex: number, field: KeypadField) => void;
  onAddSet: () => void;
  onRemoveSet: (setIndex: number) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const exercise = exerciseLibrary.find((item) => item.id === config.exerciseId)
    ?? exerciseLibrary.find((item) => item.name === config.name);
  const primary = exercise?.primaryMuscles?.join(', ');
  const secondary = exercise?.secondaryMuscles?.slice(0, 2).join(', ');
  const muscles = [primary, secondary && `pom.: ${secondary}`].filter(Boolean).join(' · ');
  const labels = trackingLabelsFor(config.exerciseId);
  const timed = labels.weight === null;

  return (
    <ObsidianCard contentStyle={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.num}>
          <Text style={styles.numText}>{index + 1}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Szczegóły: ${config.name}`} onPress={onDetails} style={styles.flex}>
          <Text style={styles.cardTitle} numberOfLines={2}>{config.name}</Text>
          {muscles ? <Text style={styles.cardMeta} numberOfLines={1}>{muscles}</Text> : null}
        </Pressable>
        <View style={styles.tools}>
          <ToolButton label="↑" accessibilityLabel={`Przesuń ${config.name} wyżej`} disabled={isFirst} onPress={() => onMove(-1)} />
          <ToolButton label="↓" accessibilityLabel={`Przesuń ${config.name} niżej`} disabled={isLast} onPress={() => onMove(1)} />
          <ToolButton label="✕" accessibilityLabel={`Usuń ${config.name}`} danger onPress={onRemove} />
        </View>
      </View>

      <View style={styles.sets}>
        <View style={styles.setsHead}>
          <Text style={[styles.setsHeadText, styles.colBadge]}>SERIA</Text>
          {timed ? null : <Text style={[styles.setsHeadText, styles.colValue]}>{labels.weight === 'KG' ? 'CIĘŻAR' : 'DOCIĄŻENIE'}</Text>}
          {timed ? null : <View style={styles.colTimes} />}
          <Text style={[styles.setsHeadText, styles.colValue]}>{timed ? 'CZAS' : 'POWT.'}</Text>
        </View>
        {config.sets.map((set, setIndex) => (
          <SwipeToDelete
            key={setIndex}
            scrollGesture={scrollGesture}
            disabled={config.sets.length <= 1}
            label={`Usuń serię ${setIndex + 1}`}
            onDelete={() => onRemoveSet(setIndex)}>
            <View style={styles.setRow}>
              <View style={styles.colBadge}>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{setIndex + 1}</Text>
                </View>
              </View>
              {timed ? null : (
                <>
                  <ValueButton
                    value={set.weight}
                    unit="kg"
                    active={activeCell?.setIndex === setIndex && activeCell.field === 'weight'}
                    activeFieldRef={activeFieldRef}
                    accessibilityLabel={`Seria ${setIndex + 1}, ciężar`}
                    onPress={() => onCell(setIndex, 'weight')}
                  />
                  <Text style={[styles.colTimes, styles.times]}>×</Text>
                </>
              )}
              <ValueButton
                value={set.reps}
                unit={timed ? 's' : 'powt.'}
                active={activeCell?.setIndex === setIndex && activeCell.field === 'reps'}
                activeFieldRef={activeFieldRef}
                accessibilityLabel={`Seria ${setIndex + 1}, ${timed ? 'czas' : 'powtórzenia'}`}
                onPress={() => onCell(setIndex, 'reps')}
              />
            </View>
          </SwipeToDelete>
        ))}
        <View style={styles.setsFoot}>
          <Pressable accessibilityRole="button" onPress={onAddSet} hitSlop={6} disabled={config.sets.length >= MAX_SET_COUNT}>
            <Text style={styles.addSetText}>＋ Dodaj serię</Text>
          </Pressable>
          {config.sets.length > 1 ? <Text style={styles.setsHint}>← przesuń serię, żeby usunąć</Text> : null}
        </View>
      </View>
    </ObsidianCard>
  );
}

function ValueButton({ value, unit, active, activeFieldRef, accessibilityLabel, onPress }: {
  value: string;
  unit: string;
  active: boolean;
  activeFieldRef: Ref<ComponentRef<typeof View>>;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const empty = value === '';
  return (
    <Pressable
      ref={active ? activeFieldRef : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}: ${empty ? 'nieustawione' : `${toDisplay(value)} ${unit}`}`}
      onPress={onPress}
      style={({ pressed }) => [styles.colValue, styles.value, active && styles.valueActive, pressed && styles.valuePressed]}>
      <Text style={[styles.valueText, empty && styles.valueEmpty]}>{empty ? '—' : toDisplay(value)}</Text>
      {empty ? null : <Text style={styles.valueUnit}>{unit}</Text>}
    </Pressable>
  );
}

function SwipeToDelete({ children, disabled, label, onDelete, scrollGesture }: {
  children: ReactNode;
  disabled: boolean;
  label: string;
  onDelete: () => void;
  scrollGesture: PlanScrollGesture;
}) {
  const offset = useSharedValue(0);
  const startX = useSharedValue(0);
  const initialOffset = useSharedValue(0);
  const open = useSharedValue(false);
  const [isOpen, setOpen] = useState(false);
  const swipe = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(!disabled)
      .activeOffsetX(isOpen ? [-12, 12] : -12)
      .failOffsetY([-9, 9])
      .onStart((event) => {
        startX.set(event.translationX);
        initialOffset.set(offset.get());
      })
      .onUpdate((event) => {
        const translation = initialOffset.get() + event.translationX - startX.get();
        offset.set(Math.min(0, Math.max(-DELETE_WIDTH, translation)));
      })
      .onEnd((event, success) => {
        if (success) {
          const toOpen = offset.get() < -DELETE_WIDTH / 2
            || (offset.get() < -12 && event.velocityX < -450);
          open.set(toOpen);
          scheduleOnRN(setOpen, toOpen);
        }
        offset.set(withTiming(open.get() ? -DELETE_WIDTH : 0, { duration: 160 }));
      });
    // Native scrolling waits only until the row wins horizontally or fails vertically.
    return Platform.OS === 'web' ? pan : pan.blocksExternalGesture(scrollGesture);
  }, [disabled, initialOffset, isOpen, offset, open, scrollGesture, startX]);
  const swipeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  return (
    <View
      style={styles.swipe}
      accessibilityActions={disabled ? undefined : [{ name: 'delete', label }]}
      onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === 'delete') onDelete(); }}>
      {disabled ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityElementsHidden={!isOpen} importantForAccessibility={isOpen ? 'auto' : 'no-hide-descendants'} tabIndex={isOpen ? 0 : -1} disabled={!isOpen} onPress={() => {
          open.set(false);
          offset.set(0);
          setOpen(false);
          onDelete();
        }} style={styles.swipeDelete}>
          <Text style={styles.swipeDeleteText}>Usuń</Text>
        </Pressable>
      )}
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <Animated.View style={[styles.swipeFront, swipeStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function ToolButton({ label, accessibilityLabel, disabled, danger, onPress }: { label: string; accessibilityLabel: string; disabled?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={4} style={[styles.tool, disabled && styles.toolDisabled]}>
      <Text style={[styles.toolText, danger && styles.toolTextDanger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  detailOverlay: { backgroundColor: workoutColors.background, zIndex: 30 },
  content: { paddingBottom: 28, paddingHorizontal: 18, paddingTop: 6 },
  title: { color: workoutColors.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.6, marginBottom: 14 },

  nameCard: { paddingBottom: 14, paddingHorizontal: 16, paddingTop: 16 },
  label: { color: SUB, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  nameRow: { alignItems: 'center', borderBottomColor: 'rgba(255,255,255,0.12)', borderBottomWidth: 1.5, flexDirection: 'row', gap: 8, marginTop: 6, paddingBottom: 6 },
  nameRowError: { borderBottomColor: '#F87171' },
  nameInput: { color: workoutColors.text, flex: 1, fontSize: 24, fontWeight: '900', letterSpacing: -0.4, minWidth: 0, paddingVertical: 2 },
  nameCount: { color: MUTE, fontSize: 11 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 11 },
  quickChip: { backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.09)', borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  quickChipActive: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: LIME },
  quickText: { color: '#CFD7D1', fontSize: 12, fontWeight: '700' },
  quickTextActive: { color: LIME },

  splitBox: { borderTopColor: 'rgba(255,255,255,0.06)', borderTopWidth: 1, marginTop: 14, paddingTop: 13 },
  splitHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  splitAside: { color: MUTE, fontSize: 10, fontWeight: '700' },
  strip: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 5, flexDirection: 'row', gap: 3, height: 8, overflow: 'hidden' },
  stripPart: { borderRadius: 3, height: '100%' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pill: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 999, flexDirection: 'row', gap: 6, paddingHorizontal: 9, paddingVertical: 4 },
  pillDot: { borderRadius: 3, height: 8, width: 8 },
  pillText: { color: '#CFD7D1', fontSize: 11.5, fontWeight: '700' },
  pillPercent: { color: workoutColors.text },
  splitEmpty: { color: MUTE, fontSize: 12 },
  focusButton: { alignSelf: 'flex-start', marginTop: 10 },
  focusButtonText: { color: LIME, fontSize: 12.5, fontWeight: '700' },
  focusInput: { backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)', borderRadius: 13, borderWidth: 1, color: workoutColors.text, fontSize: 13.5, marginTop: 10, minHeight: 52, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },

  sectionRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 9, marginHorizontal: 2, marginTop: 20 },
  sectionLabel: { color: SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4 },
  sectionCount: { color: LIME, fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },
  list: { gap: 9 },

  emptyEdge: { borderRadius: 30, padding: 1 },
  empty: { alignItems: 'center', borderRadius: 29, overflow: 'hidden', paddingBottom: 20, paddingHorizontal: 18, paddingTop: 22 },
  emptyTitle: { color: workoutColors.text, fontSize: 17, fontWeight: '900' },
  emptyText: { color: '#CFE7C4', fontSize: 12.5, lineHeight: 18, marginBottom: 16, marginTop: 5, textAlign: 'center' },
  emptyButtonShadow: {
    borderRadius: 999,
    ...Platform.select({
      web: { boxShadow: '0 8px 24px rgba(163,230,53,0.35)' },
      default: { elevation: 8, shadowColor: LIME, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 14 },
    }),
  },
  emptyButton: { alignItems: 'center', borderRadius: 999, height: 48, justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 22 },
  emptyButtonText: { color: '#061006', fontSize: 15, fontWeight: '900' },

  card: { paddingBottom: 11, paddingHorizontal: 12, paddingTop: 12 },
  cardHead: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  num: { alignItems: 'center', backgroundColor: 'rgba(163,230,53,0.12)', borderRadius: 10, height: 30, justifyContent: 'center', width: 30 },
  numText: { color: LIME, fontSize: 13, fontWeight: '900' },
  cardTitle: { color: workoutColors.text, fontSize: 14.5, fontWeight: '900', lineHeight: 18 },
  cardMeta: { color: SUB, fontSize: 11, marginTop: 2 },
  tools: { flexDirection: 'row', gap: 4 },
  tool: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 9, borderWidth: 1, height: 28, justifyContent: 'center', width: 28 },
  toolDisabled: { opacity: 0.3 },
  toolText: { color: SUB, fontSize: 12, fontWeight: '800' },
  toolTextDanger: { color: '#FCA5A5' },

  sets: { backgroundColor: 'rgba(0,0,0,0.25)', borderColor: 'rgba(255,255,255,0.05)', borderRadius: 14, borderWidth: 1, marginTop: 10, overflow: 'hidden' },
  setsHead: { alignItems: 'center', flexDirection: 'row', paddingBottom: 4, paddingHorizontal: 10, paddingTop: 7 },
  setsHeadText: { color: MUTE, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' },
  colBadge: { alignItems: 'center', width: 34 },
  colValue: { flex: 1 },
  colTimes: { width: 18 },
  setRow: { alignItems: 'center', backgroundColor: '#0B0E0C', flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 3 },
  badge: { alignItems: 'center', backgroundColor: 'rgba(163,230,53,0.12)', borderRadius: 8, height: 24, justifyContent: 'center', width: 24 },
  badgeText: { color: LIME, fontSize: 12, fontWeight: '900' },
  times: { color: MUTE, fontWeight: '800', textAlign: 'center' },
  value: { alignItems: 'center', borderColor: 'transparent', borderRadius: 11, borderWidth: 1.5, flexDirection: 'row', gap: 3, height: 36, justifyContent: 'center' },
  valueActive: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: LIME },
  valuePressed: { backgroundColor: 'rgba(255,255,255,0.04)' },
  valueText: { color: workoutColors.text, fontSize: 17, fontVariant: ['tabular-nums'], fontWeight: '900' },
  valueEmpty: { color: '#3D4640' },
  valueUnit: { color: MUTE, fontSize: 10.5, fontWeight: '800', marginTop: 3 },
  swipe: { borderTopColor: 'rgba(255,255,255,0.045)', borderTopWidth: 1, overflow: 'hidden' },
  swipeDelete: { alignItems: 'center', backgroundColor: '#7F1D1D', bottom: 0, justifyContent: 'center', position: 'absolute', right: 0, top: 0, width: DELETE_WIDTH },
  swipeDeleteText: { color: '#FECACA', fontSize: 12, fontWeight: '900' },
  swipeFront: { backgroundColor: '#0B0E0C' },
  setsFoot: { alignItems: 'center', borderTopColor: 'rgba(255,255,255,0.045)', borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 9, paddingHorizontal: 12, paddingTop: 8 },
  addSetText: { color: LIME, fontSize: 12.5, fontWeight: '800' },
  setsHint: { color: MUTE, fontSize: 10.5 },

  addMore: { alignItems: 'center', borderColor: 'rgba(163,230,53,0.4)', borderRadius: 15, borderStyle: 'dashed', borderWidth: 1.5, height: 50, justifyContent: 'center', marginTop: 1 },
  addMorePressed: { backgroundColor: 'rgba(163,230,53,0.05)' },
  addMoreText: { color: LIME, fontSize: 14, fontWeight: '800' },

  footer: { paddingBottom: 10, paddingHorizontal: 18, paddingTop: 8 },
  summary: { flexDirection: 'row', gap: 14, justifyContent: 'center', marginBottom: 6 },
  summaryText: { color: SUB, fontSize: 12 },
  summaryStrong: { color: workoutColors.text, fontWeight: '800' },
  need: { color: SUB, fontSize: 12, marginBottom: 9, minHeight: 16, textAlign: 'center' },
  needOk: { color: '#B9F27A' },
  needError: { color: '#F87171' },
  needMissing: { color: '#FBBF24', fontWeight: '800' },
  ctaShadow: {
    borderRadius: 19,
    ...Platform.select({
      web: { boxShadow: '0 8px 26px rgba(163,230,53,0.28)' },
      default: { elevation: 8, shadowColor: LIME, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 16 },
    }),
  },
  ctaOff: { opacity: 0.45 },
  ctaPressed: { transform: [{ translateY: 2 }] },
  cta: { alignItems: 'center', borderRadius: 19, height: 56, justifyContent: 'center', overflow: 'hidden' },
  ctaText: { color: '#061006', fontSize: 16, fontWeight: '900' },
  ctaLip: { backgroundColor: 'rgba(0,0,0,0.18)', bottom: 0, height: 3, left: 0, position: 'absolute', right: 0 },
});

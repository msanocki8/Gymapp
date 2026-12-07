import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { ViewStyle } from 'react-native';
import { ExerciseDetailModal } from '@/components/exercise-detail-modal';
import { ExercisePickerModal } from '@/components/exercise-picker-modal';
import { WorkoutSaveOverlay } from '@/components/workout-save-overlay';
import { WorkoutProgressBox, WorkoutRestBar } from '@/components/workout-progress-box';
import { ObsidianCard } from '@/components/obsidian-card';
import type { ExerciseProgressState } from '@/components/workout-progress-box';
import type { SaveOverlayItem, SaveOverlayResult, SaveOverlayStatus } from '@/components/workout-save-overlay';
import { MuscleVolumePanel } from '@/components/muscle-volume-panel';
import { WorkoutHeader, WorkoutScreen, WorkoutButton, workoutColors, workoutStyles } from '@/components/workout-ui';
import { exerciseLibrary, Exercise } from '@/constants/exercise-library';
import { WorkoutExerciseConfig, WorkoutPlan, useGymApp } from '@/hooks/use-gym-app';
import { activeWorkout } from '@/lib/active-workout-store';
import { AnalysisPeriod, areAllSetsCompleted, calculateMuscleVolume, getLocalWeekKey, VolumeExercise } from '@/lib/muscle-volume';
import { trackingLabelsFor, useCustomExercises } from '@/lib/custom-exercise-store';

const DEFAULT_SETS_PER_EXERCISE = 3;
const DEFAULT_REST_SECONDS = 90;
const seriesRowGradient = ['rgba(255, 255, 255, 0.025)', 'rgba(0, 0, 0, 0)'] as const;
const seriesFieldGradient = ['rgba(255, 255, 255, 0.03)', 'rgba(0, 0, 0, 0)'] as const;
const seriesButtonGlow: ViewStyle & { boxShadow?: string } = Platform.select({
  web: { boxShadow: '0 5px 18px rgba(34, 197, 94, 0.3)' },
  default: {
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 12,
    elevation: 5,
  },
}) ?? {};
const EMPTY_PLAN: WorkoutPlan = {
  id: '',
  name: '',
  focus: '',
  duration: 0,
  exercises: [],
  source: 'created',
};
const QUICK_START_PLAN: WorkoutPlan = {
  id: 'quick-start',
  name: 'Szybki trening',
  focus: 'NOWY TRENING',
  duration: 0,
  exercises: [],
  source: 'created',
};
const exerciseAliases: Record<string, string> = {
  'Unoszenie bokiem': 'lateral-raise',
  'Prostowanie ramion': 'triceps-pushdown',
  Podciąganie: 'pull-up',
  'Uginanie ramion': 'dumbbell-curl',
};

type SetStatus = 'pending' | 'completed';
type ExerciseSetStatuses = SetStatus[][];
type SessionDraft = {
  exerciseConfigs: WorkoutExerciseConfig[];
  setStatuses: ExerciseSetStatuses;
  notes: string;
};
const EMPTY_SESSION_DRAFT: SessionDraft = {
  exerciseConfigs: [],
  setStatuses: [],
  notes: '',
};
type KeypadTarget = {
  exerciseIndex: number;
  setIndex: number;
  field: 'weight' | 'reps';
};

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainingSeconds = (seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

function readStoredTimestamp(key: string | null) {
  if (Platform.OS !== 'web' || !key || typeof window === 'undefined') return null;
  const value = window.localStorage.getItem(key);
  const timestamp = value === null ? NaN : Number(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
}

function writeStoredTimestamp(key: string | null, timestamp: number | null) {
  if (Platform.OS !== 'web' || !key || typeof window === 'undefined') return;
  if (timestamp === null) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, String(timestamp));
  }
}

function getStoredDraftKey(planId: string) {
  return `gymapp:workout-draft:${planId}`;
}

function splitStoredDraft(value: string) {
  const chunks: string[] = [];
  let chunk = '';
  let byteLength = 0;
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    const characterBytes = codePoint <= 0x7f ? 1 : codePoint <= 0x7ff ? 2 : codePoint <= 0xffff ? 3 : 4;
    if (byteLength + characterBytes > 1500) {
      chunks.push(chunk);
      chunk = '';
      byteLength = 0;
    }
    chunk += character;
    byteLength += characterBytes;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function getNativeDraftChunkCount(manifest: string | null) {
  const match = manifest?.match(/^v1:(\d+)$/);
  const count = match ? Number(match[1]) : 0;
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error('Zapisany szkic treningu ma nieprawidłowy format.');
  }
  return count;
}

function isSessionDraft(value: unknown): value is SessionDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<SessionDraft>;
  return Array.isArray(draft.exerciseConfigs)
    && draft.exerciseConfigs.every((exercise) =>
      typeof exercise.name === 'string'
      && Array.isArray(exercise.sets)
      && exercise.sets.every((set) =>
        typeof set.weight === 'string'
        && typeof set.reps === 'string'
        && (set.previous === undefined || typeof set.previous === 'string')
        && (set.targetRir === undefined
          || (typeof set.targetRir === 'number' && Number.isInteger(set.targetRir) && set.targetRir >= 0 && set.targetRir <= 5))))
    && Array.isArray(draft.setStatuses)
    && draft.setStatuses.every((statuses) =>
      Array.isArray(statuses)
      && statuses.every((status) => status === 'pending' || status === 'completed'))
    && typeof draft.notes === 'string';
}

async function readStoredDraft(planId: string): Promise<SessionDraft | null> {
  const key = getStoredDraftKey(planId);
  let value: string | null;
  if (Platform.OS === 'web') {
    value = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } else {
    const manifest = await SecureStore.getItemAsync(key);
    if (manifest === null) return null;
    const chunkCount = getNativeDraftChunkCount(manifest);
    if (chunkCount === 0) throw new Error('Zapisany szkic treningu ma nieprawidłowy format.');
    const chunks = await Promise.all(
      Array.from({ length: chunkCount }, (_, index) =>
        SecureStore.getItemAsync(`${key}:part:${index}`)),
    );
    if (chunks.some((chunk) => chunk === null)) {
      throw new Error('Nie udało się odczytać całego zapisanego szkicu treningu.');
    }
    value = chunks.join('');
  }
  if (value === null) return null;

  const parsed: unknown = JSON.parse(value);
  if (!isSessionDraft(parsed)) {
    throw new Error('Zapisany szkic treningu ma nieprawidłowy format.');
  }
  return parsed;
}

async function writeStoredDraft(planId: string, draft: SessionDraft) {
  const key = getStoredDraftKey(planId);
  const value = JSON.stringify(draft);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    return;
  }
  const chunks = splitStoredDraft(value);
  const previousCount = getNativeDraftChunkCount(await SecureStore.getItemAsync(key));
  await Promise.all(chunks.map((chunk, index) =>
    SecureStore.setItemAsync(`${key}:part:${index}`, chunk)));
  await SecureStore.setItemAsync(key, `v1:${chunks.length}`);
  await Promise.all(
    Array.from({ length: Math.max(0, previousCount - chunks.length) }, (_, index) =>
      SecureStore.deleteItemAsync(`${key}:part:${chunks.length + index}`)),
  );
}

async function deleteStoredDraft(planId: string) {
  const key = getStoredDraftKey(planId);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key);
    return;
  }
  const chunkCount = getNativeDraftChunkCount(await SecureStore.getItemAsync(key));
  await Promise.all([
    SecureStore.deleteItemAsync(key),
    ...Array.from({ length: chunkCount }, (_, index) =>
      SecureStore.deleteItemAsync(`${key}:part:${index}`)),
  ]);
}

function formatSetCount(count: number) {
  if (count === 1) return '1 seria';
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  return `${count} ${lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14) ? 'serie' : 'serii'}`;
}

function buildSaveOverlayItems(
  performed: WorkoutExerciseConfig[],
  planned: WorkoutExerciseConfig[],
  fallbackName: string,
): SaveOverlayItem[] {
  const source = performed.length > 0 ? performed : planned;
  const items = source.slice(0, 3).map((exercise) => ({
    name: exercise.name,
    detail: performed.length > 0 ? formatSetCount(exercise.sets.length) : 'bez wykonanych serii',
  }));
  return items.length > 0 ? items : [{ name: fallbackName || 'Trening', detail: 'zapis treningu' }];
}

function clearWorkoutTimerStorage(startKey: string | null, restKey: string | null) {
  writeStoredTimestamp(startKey, null);
  writeStoredTimestamp(restKey, null);
}

function confirmWorkoutExit(onConfirm: () => void) {
  const message = 'Czy na pewno chcesz wyjść i usunąć progres treningu?';
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(message)) onConfirm();
    return;
  }

  Alert.alert('Zakończyć trening?', message, [
    { text: 'Zostań', style: 'cancel' },
    { text: 'Wyjdź', style: 'destructive', onPress: onConfirm },
  ]);
}

function createSessionDraft(plan: { id: string; exercises: string[]; exerciseConfigs?: WorkoutExerciseConfig[] }): SessionDraft {
  const exerciseConfigs = plan.exercises.map((name) => {
    const config = plan.exerciseConfigs?.find((item) => item.name === name);
    return config
      ? { ...config, sets: config.sets.map((set) => ({ ...set })) }
      : {
        name,
        exerciseId: exerciseLibrary.find((exercise) => exercise.name === name)?.id,
        sets: Array.from({ length: DEFAULT_SETS_PER_EXERCISE }, () => ({ weight: '', reps: '', previous: '—' })),
      };
  });
  return {
    exerciseConfigs,
    setStatuses: exerciseConfigs.map((config) => Array<SetStatus>(config.sets.length).fill('pending')),
    notes: '',
  };
}

export default function WorkoutSessionScreen() {
  const { items: savedCustomExercises } = useCustomExercises();
  const { height: windowHeight } = useWindowDimensions();
  const router = useRouter();
  const { planId, quick } = useLocalSearchParams<{ planId?: string; quick?: string }>();
  const isQuickStart = quick === '1';
  const { plans, sessions, recordSession } = useGymApp();
  const plan = plans.find((item) => item.id === planId);
  const [draftsByPlan, setDraftsByPlan] = useState<Record<string, SessionDraft>>(() =>
    isQuickStart
      ? { [QUICK_START_PLAN.id]: activeWorkout.getDraft<SessionDraft>(QUICK_START_PLAN.id) ?? EMPTY_SESSION_DRAFT }
      : {});
  const [draftLoadedPlanId, setDraftLoadedPlanId] = useState<string | null>(() =>
    isQuickStart ? QUICK_START_PLAN.id : null);
  const [draftStorageError, setDraftStorageError] = useState<string | null>(null);
  const [draftLoadAttempt, setDraftLoadAttempt] = useState(0);
  const draftWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const latestDraftToPersist = useRef<{ planId: string; draft: SessionDraft } | null>(null);
  const draftsByPlanRef = useRef(draftsByPlan);
  const completedDraftPlanIds = useRef(new Set<string>());
  const [isEditingExercises, setIsEditingExercises] = useState(false);
  const [isExercisePickerVisible, setIsExercisePickerVisible] = useState(isQuickStart);
  const [customExercises, setCustomExercises] = useState<Exercise[]>([]);
  const [recentExerciseIds, setRecentExerciseIds] = useState<string[]>([]);
  const [expandedExerciseIndex, setExpandedExerciseIndex] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [analysisWeekKey, setAnalysisWeekKey] = useState(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return getLocalWeekKey(Date.now(), timeZone);
  });
  const [restRemainingSeconds, setRestRemainingSeconds] = useState(0);
  const [restTotalSeconds, setRestTotalSeconds] = useState(DEFAULT_REST_SECONDS);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [restCardBottom, setRestCardBottom] = useState(Number.POSITIVE_INFINITY);
  const [isMuscleSheetOpen, setIsMuscleSheetOpen] = useState(false);
  const muscleSheetHeight = windowHeight * 0.85;
  const muscleSheetOffset = useSharedValue(0);
  const muscleSheetScrollOffset = useSharedValue(0);
  const muscleSheetDragStartedAtTop = useSharedValue(false);
  const [selectedDetail, setSelectedDetail] = useState<Exercise | null>(null);
  const [keypadTarget, setKeypadTarget] = useState<KeypadTarget | null>(null);
  const [keypadValue, setKeypadValue] = useState('');
  const [analysisPeriod, setAnalysisPeriod] = useState<AnalysisPeriod>('session');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOverlay, setSaveOverlay] = useState<{ items: SaveOverlayItem[]; status: SaveOverlayStatus } | null>(null);
  const saveOverlayFinished = useRef<((result: SaveOverlayResult) => void) | null>(null);
  const openMuscleSheet = () => {
    muscleSheetOffset.set(0);
    muscleSheetScrollOffset.set(0);
    setIsMuscleSheetOpen(true);
  };
  const closeMuscleSheet = () => setIsMuscleSheetOpen(false);
  const muscleSheetScrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      muscleSheetScrollOffset.set(event.contentOffset.y);
    },
  });
  const muscleSheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: muscleSheetOffset.get() }],
  }));
  const muscleSheetBackdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      muscleSheetOffset.get(),
      [0, muscleSheetHeight],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));
  const createMuscleSheetPan = (onlyWhenScrollIsAtTop = false) => {
    const pan = Gesture.Pan()
      .activeOffsetY(6)
      .failOffsetY([-10000, -6])
      .failOffsetX([-24, 24]);

    if (onlyWhenScrollIsAtTop) {
      pan.onBegin(() => {
        'worklet';
        muscleSheetDragStartedAtTop.set(muscleSheetScrollOffset.get() <= 1);
      });
    }

    pan
      .onUpdate((event) => {
        'worklet';
        if (!onlyWhenScrollIsAtTop || muscleSheetDragStartedAtTop.get()) {
          muscleSheetOffset.set(Math.max(0, event.translationY));
        }
      })
      .onEnd((event) => {
        'worklet';
        if (onlyWhenScrollIsAtTop && !muscleSheetDragStartedAtTop.get()) {
          return;
        }

        if (muscleSheetOffset.get() > 120 || event.velocityY > 800) {
          muscleSheetOffset.set(
            withTiming(muscleSheetHeight + 48, { duration: 220 }, (finished) => {
              'worklet';
              if (finished) {
                scheduleOnRN(closeMuscleSheet);
              }
            }),
          );
          return;
        }

        muscleSheetOffset.set(
          withSpring(0, { damping: 30, stiffness: 300, overshootClamping: true }),
        );
      })
      .onFinalize((_event, success) => {
        'worklet';
        if (!success && muscleSheetOffset.get() > 0) {
          muscleSheetOffset.set(
            withSpring(0, { damping: 30, stiffness: 300, overshootClamping: true }),
          );
        }
      });

    return pan;
  };
  const muscleSheetHeaderPan = createMuscleSheetPan();
  const muscleSheetContentPan = createMuscleSheetPan(true);
  const muscleSheetNativeScroll = Gesture.Native();
  const muscleSheetHeaderContent = (
    <View>
      <View style={styles.muscleSheetHandle}>
        <View style={styles.muscleSheetGrabber} />
      </View>
      <View style={styles.muscleSheetHeader}>
        <Text style={styles.muscleSheetTitle}>Anatomia i trening</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zamknij analizę mięśni"
          onPress={closeMuscleSheet}
          style={styles.muscleSheetClose}>
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={16}
            tintColor="#F5F7F2"
          />
        </Pressable>
      </View>
    </View>
  );
  const startedAt = useRef<number | null>(null);
  const restDeadline = useRef<number | null>(null);
  const allowExitRef = useRef(false);
  const savingRef = useRef(false);
  const [allowExit, setAllowExit] = useState(false);
  const workoutStartKey = plan ? `gymapp:workout-start:${plan.id}` : isQuickStart ? 'gymapp:workout-start:quick-start' : null;
  const restDeadlineKey = plan ? `gymapp:workout-rest:${plan.id}` : isQuickStart ? 'gymapp:workout-rest:quick-start' : null;
  const activePlan = plan ?? (isQuickStart ? QUICK_START_PLAN : EMPTY_PLAN);

  function enqueueDraftStorageOperation(operation: () => Promise<void>) {
    const queuedOperation = draftWriteQueue.current.then(operation);
    draftWriteQueue.current = queuedOperation.catch((error: unknown) => {
      console.error('Nie udało się zapisać szkicu treningu.', error);
    });
    return queuedOperation;
  }

  useEffect(() => {
    draftsByPlanRef.current = draftsByPlan;
  }, [draftsByPlan]);

  useEffect(() => {
    if (!plan || !planId) return;
    let isActive = true;
    void readStoredDraft(plan.id)
      .then((storedDraft) => {
        if (!isActive) return;
        completedDraftPlanIds.current.delete(plan.id);
        const draft = draftsByPlanRef.current[plan.id]
          ?? activeWorkout.getDraft<SessionDraft>(plan.id)
          ?? storedDraft
          ?? createSessionDraft(plan);
        setDraftsByPlan((current) => current[plan.id]
          ? current
          : { ...current, [plan.id]: draft });
        setDraftStorageError(null);
        setDraftLoadedPlanId(plan.id);
      })
      .catch((error: unknown) => {
        if (!isActive) return;
        console.error('Nie udało się odczytać szkicu treningu.', error);
        setDraftStorageError('Nie udało się odczytać zapisanego szkicu treningu.');
      });

    return () => {
      isActive = false;
    };
  }, [draftLoadAttempt, plan, planId]);

  useEffect(() => {
    if (!plan || draftLoadedPlanId !== plan.id) return;
    const draft = draftsByPlan[plan.id];
    if (!draft || completedDraftPlanIds.current.has(plan.id)) return;

    const timer = setTimeout(() => {
      if (completedDraftPlanIds.current.has(plan.id)) return;
      void enqueueDraftStorageOperation(() => writeStoredDraft(plan.id, draft))
        .then(() => setDraftStorageError(null))
        .catch((error: unknown) => {
          console.error('Nie udało się zapisać szkicu treningu.', error);
          setDraftStorageError('Nie udało się zapisać szkicu treningu na tym urządzeniu.');
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [draftLoadedPlanId, draftsByPlan, plan]);

  const activeDraftForPersistence = plan && draftLoadedPlanId === plan.id
    ? draftsByPlan[plan.id]
    : undefined;
  useEffect(() => {
    latestDraftToPersist.current = activeDraftForPersistence && plan
      ? { planId: plan.id, draft: activeDraftForPersistence }
      : null;
  }, [activeDraftForPersistence, plan]);

  useEffect(() => () => {
    const pendingDraft = latestDraftToPersist.current;
    if (!pendingDraft || completedDraftPlanIds.current.has(pendingDraft.planId)) return;
    void enqueueDraftStorageOperation(() => writeStoredDraft(pendingDraft.planId, pendingDraft.draft))
      .catch((error: unknown) => {
        console.error('Nie udało się zapisać szkicu treningu podczas zamykania ekranu.', error);
      });
  }, []);

  async function discardActiveWorkoutDraft() {
    const activePlanId = activePlan.id;
    if (!activePlanId) return false;

    const activeDraft = draftsByPlanRef.current[activePlanId] ?? draftsByPlan[activePlanId];
    latestDraftToPersist.current = null;
    completedDraftPlanIds.current.add(activePlanId);
    try {
      await enqueueDraftStorageOperation(() => deleteStoredDraft(activePlanId));
    } catch (error) {
      completedDraftPlanIds.current.delete(activePlanId);
      if (activeDraft) latestDraftToPersist.current = { planId: activePlanId, draft: activeDraft };
      console.error('Nie udało się usunąć szkicu treningu.', error);
      setDraftStorageError('Nie udało się usunąć szkicu treningu z tego urządzenia.');
      const message = 'Nie udało się usunąć szkicu treningu. Postęp pozostał zapisany.';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(message);
      } else {
        Alert.alert('Nie udało się usunąć treningu', message);
      }
      return false;
    }

    setDraftsByPlan((current) => {
      const { [activePlanId]: _discardedDraft, ...remainingDrafts } = current;
      return remainingDrafts;
    });
    setDraftLoadedPlanId(null);
    setDraftStorageError(null);
    return true;
  }

  const disableWorkoutRemovalPrevention = usePreventRemove(Boolean((plan || isQuickStart) && !allowExit), ({ repeat }) => {
    if (savingRef.current) return;
    const leaveWorkout = async () => {
      if (!await discardActiveWorkoutDraft()) return;
      clearWorkoutTimerStorage(workoutStartKey, restDeadlineKey);
      activeWorkout.end(activePlan.id);
      allowExitRef.current = true;
      setAllowExit(true);
      repeat();
    };
    confirmWorkoutExit(leaveWorkout);
  });

  useEffect(() => {
    const now = Date.now();
    const storedStart = readStoredTimestamp(workoutStartKey);
    const backgroundState = activeWorkout.getState();
    const backgroundStart = backgroundState.isActive
      && backgroundState.planId === (plan?.id ?? null)
      && backgroundState.isQuickStart === isQuickStart
      ? backgroundState.startTime
      : null;
    startedAt.current = storedStart ?? backgroundStart ?? now;
    if (storedStart === null) writeStoredTimestamp(workoutStartKey, startedAt.current);
    if (workoutStartKey) {
      activeWorkout.open({
        planId: plan?.id ?? null,
        isQuickStart,
        planName: activePlan.name,
        startTime: startedAt.current,
      });
    }

    const storedRestDeadline = readStoredTimestamp(restDeadlineKey);
    restDeadline.current = storedRestDeadline !== null && storedRestDeadline > now
      ? storedRestDeadline
      : null;
    if (restDeadline.current === null) writeStoredTimestamp(restDeadlineKey, null);

    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const updateTimers = () => {
      const now = Date.now();
      if (startedAt.current !== null) {
        setElapsedSeconds(Math.floor((now - startedAt.current) / 1000));
      }
      const deadline = restDeadline.current;
      if (deadline !== null) {
        const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
        setRestRemainingSeconds(remaining);
        if (remaining === 0) {
          restDeadline.current = null;
          writeStoredTimestamp(restDeadlineKey, null);
        }
      } else {
        setRestRemainingSeconds(0);
      }
      const weekKey = getLocalWeekKey(now, timeZone);
      setAnalysisWeekKey((current) => current === weekKey ? current : weekKey);
    };
    updateTimers();
    const timer = setInterval(updateTimers, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') updateTimers();
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('pageshow', updateTimers);
      window.addEventListener('focus', updateTimers);
    }

    return () => {
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pageshow', updateTimers);
        window.removeEventListener('focus', updateTimers);
      }
    };
  }, [restDeadlineKey, workoutStartKey]);

  const draft = draftsByPlan[activePlan.id] ?? EMPTY_SESSION_DRAFT;
  const { exerciseConfigs, setStatuses, notes } = draft;
  const sessionExerciseNames = exerciseConfigs.map((config) => config.name);
  const completedExercises = setStatuses.filter(areAllSetsCompleted).length;
  const exerciseProgress: ExerciseProgressState[] = exerciseConfigs.map((_, index) => {
    const statuses = setStatuses[index] ?? [];
    if (areAllSetsCompleted(statuses)) return 'done';
    return statuses.some((status) => status === 'completed') ? 'partial' : 'todo';
  });
  const showMiniRestTimer = scrollOffset >= restCardBottom;
  const currentDraft = draftsByPlan[activePlan.id];
  useEffect(() => {
    if (!currentDraft) return;
    activeWorkout.saveDraft(activePlan.id, currentDraft);
    activeWorkout.setProgress(completedExercises, exerciseConfigs.length);
  }, [currentDraft, activePlan.id, completedExercises, exerciseConfigs.length]);
  const previousPerformanceByExercise = useMemo(() => {
    const byId = new Map<string, WorkoutExerciseConfig['sets']>();
    const byName = new Map<string, { exerciseId?: string; sets: WorkoutExerciseConfig['sets'] }>();
    const orderedSessions = [...sessions].sort((a, b) => b.completedAt - a.completedAt);

    for (const session of orderedSessions) {
      for (const exercise of session.exercisePerformance ?? []) {
        const exerciseId = exercise.exerciseId
          ?? exerciseLibrary.find((item) => item.name === exercise.name)?.id
          ?? exerciseAliases[exercise.name];
        const nameKey = exercise.name.trim().toLocaleLowerCase('pl-PL');
        if (exerciseId && !byId.has(exerciseId)) byId.set(exerciseId, exercise.sets);
        if (!byName.has(nameKey)) byName.set(nameKey, { exerciseId, sets: exercise.sets });
      }
    }

    return { byId, byName };
  }, [sessions]);
  const volumeExercises = useMemo<VolumeExercise[]>(() => exerciseConfigs.map((config, exerciseIndex) => ({
    exerciseId: config.exerciseId ?? savedCustomExercises.find((exercise) => exercise.name === config.name)?.id
      ?? exerciseLibrary.find((exercise) => exercise.name === config.name)?.id,
    name: config.name,
    sets: config.sets.map((set, setIndex) => ({
      status: setStatuses[exerciseIndex]?.[setIndex] ?? 'pending',
      reps: set.reps,
    })),
  })), [savedCustomExercises, exerciseConfigs, setStatuses]);
  const historicalSessions = useMemo(() => sessions.map((session) => ({
    completedAt: session.completedAt,
    exercisePerformance: session.exercisePerformance?.map((exercise) => ({
      exerciseId: exercise.exerciseId ?? exerciseLibrary.find((item) => item.name === exercise.name)?.id,
      name: exercise.name,
      sets: exercise.sets.map((set) => ({ ...set, completed: true })),
    })),
  })), [sessions]);
  const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const sessionMuscleVolumes = useMemo(() => calculateMuscleVolume({
    exercises: volumeExercises,
    period: 'session',
    timeZone: localTimeZone,
  }), [volumeExercises, localTimeZone]);
  const weeklyMuscleVolumes = useMemo(() => calculateMuscleVolume({
    exercises: volumeExercises,
    sessions: historicalSessions,
    period: 'week',
    weekKey: analysisWeekKey,
    timeZone: localTimeZone,
  }), [volumeExercises, historicalSessions, analysisWeekKey, localTimeZone]);
  const muscleVolumes = analysisPeriod === 'session' ? sessionMuscleVolumes : weeklyMuscleVolumes;
  const keypadConfig = keypadTarget ? exerciseConfigs[keypadTarget.exerciseIndex] : undefined;
  const keypadLabels = trackingLabelsFor(keypadConfig?.exerciseId);
  const muscleSheetContent = (
    <MuscleVolumePanel
      volumes={muscleVolumes}
      sessionVolumes={sessionMuscleVolumes}
      weeklyVolumes={weeklyMuscleVolumes}
      period={analysisPeriod}
      onPeriodChange={setAnalysisPeriod}
    />
  );

  if (!plan && !isQuickStart) {
    return (
      <WorkoutScreen>
        <WorkoutHeader eyebrow="TRENING" onBack={() => router.replace('/workout-flow')} />
        <View style={styles.missingPlan}>
          <Text style={styles.missingTitle}>Nie znaleziono tego planu</Text>
          <Text style={workoutStyles.subtitle}>
            Wybierz jeden z dostępnych planów, żeby rozpocząć trening.
          </Text>
          <View style={styles.missingButton}>
            <WorkoutButton label="Wybierz plan" onPress={() => router.replace('/workout-flow')} />
          </View>
        </View>
      </WorkoutScreen>
    );
  }

  if ((plan && draftLoadedPlanId !== plan.id) || (isQuickStart && draftLoadedPlanId !== QUICK_START_PLAN.id)) {
    return (
      <WorkoutScreen>
        <View className="flex-1 items-center justify-center gap-3 px-6">
          {draftStorageError ? (
            <>
              <Text accessibilityRole="alert" className="text-center text-sm text-red-200">
                {draftStorageError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDraftLoadAttempt((current) => current + 1)}
                className="rounded-xl bg-white/10 px-4 py-3 active:opacity-75">
                <Text className="text-sm font-bold text-white">Spróbuj ponownie</Text>
              </Pressable>
            </>
          ) : (
            <>
              <ActivityIndicator color={workoutColors.neon} />
              <Text className="text-sm text-white/60">Przywracanie szkicu treningu…</Text>
            </>
          )}
        </View>
      </WorkoutScreen>
    );
  }

  function updateDraft(updater: (current: SessionDraft) => SessionDraft) {
    setDraftsByPlan((current) => ({
      ...current,
      [activePlan.id]: updater(current[activePlan.id] ?? createSessionDraft(activePlan)),
    }));
  }

  function setRestTimer(seconds: number) {
    const remaining = Math.max(0, Math.floor(seconds));
    const deadline = remaining > 0 ? Date.now() + remaining * 1000 : null;
    restDeadline.current = deadline;
    setRestRemainingSeconds(remaining);
    if (remaining > 0) setRestTotalSeconds(remaining);
    writeStoredTimestamp(restDeadlineKey, deadline);
  }

  function getRestTimerRemaining() {
    const deadline = restDeadline.current;
    return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  function toggleSetCompleted(exerciseIndex: number, setIndex: number) {
    const isCompleted = setStatuses[exerciseIndex]?.[setIndex] === 'completed';
    updateDraft((current) => {
      const statuses = current.setStatuses.map((exercise) => [...exercise]);
      statuses[exerciseIndex][setIndex] = isCompleted ? 'pending' : 'completed';
      return { ...current, setStatuses: statuses };
    });
    if (!isCompleted) setRestTimer(DEFAULT_REST_SECONDS);
  }

  function addExercise(exercise: Exercise) {
    const sets = Array.from({ length: DEFAULT_SETS_PER_EXERCISE }, () => ({
      weight: '',
      reps: '',
      previous: '—',
    }));
    updateDraft((current) => current.exerciseConfigs.some((config) => config.exerciseId
      ? config.exerciseId === exercise.id
      : config.name === exercise.name) ? current : ({
      ...current,
      exerciseConfigs: [...current.exerciseConfigs, {
        name: exercise.name,
        exerciseId: exercise.id,
        sets,
      }],
      setStatuses: [...current.setStatuses, Array<SetStatus>(sets.length).fill('pending')],
    }));
    setRecentExerciseIds((current) => [exercise.id, ...current.filter((id) => id !== exercise.id)].slice(0, 5));
    setIsExercisePickerVisible(false);
  }

  function removeExercise(index: number) {
    if (!exerciseConfigs[index]) return;
    if (exerciseConfigs.length <= 1 && !isQuickStart) {
      const message = 'Trening musi zawierać co najmniej jedno ćwiczenie.';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(message);
      } else {
        Alert.alert('Nie można usunąć ćwiczenia', message);
      }
      return;
    }
    updateDraft((current) => ({
      ...current,
      exerciseConfigs: current.exerciseConfigs.filter((_, currentIndex) => currentIndex !== index),
      setStatuses: current.setStatuses.filter((_, currentIndex) => currentIndex !== index),
    }));
    setExpandedExerciseIndex((current) => {
      if (current === null || current === index) return null;
      return current > index ? current - 1 : current;
    });
    setKeypadTarget(null);
  }

  function moveExercise(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= exerciseConfigs.length) return;

    updateDraft((current) => {
      const exerciseConfigs = [...current.exerciseConfigs];
      const [movedConfig] = exerciseConfigs.splice(index, 1);
      if (!movedConfig) return current;
      exerciseConfigs.splice(targetIndex, 0, movedConfig);

      const setStatuses = [...current.setStatuses];
      const [movedStatuses] = setStatuses.splice(index, 1);
      if (!movedStatuses) return current;
      setStatuses.splice(targetIndex, 0, movedStatuses);

      return { ...current, exerciseConfigs, setStatuses };
    });
    setExpandedExerciseIndex((current) => {
      if (current === index) return targetIndex;
      if (current === targetIndex) return index;
      return current;
    });
    setKeypadTarget(null);
  }

  function toggleExercise(index: number) {
    setExpandedExerciseIndex((current) => current === index ? null : index);
  }

  function openExerciseDetails(exerciseIndex: number) {
    const config = exerciseConfigs[exerciseIndex];
    const exercise = exerciseLibrary.find((item) => item.id === config?.exerciseId)
      ?? exerciseLibrary.find((item) => item.name === config?.name)
      ?? exerciseLibrary.find((item) => item.id === exerciseAliases[config?.name ?? ''])
      ?? customExercises.find((item) => item.id === config?.exerciseId || item.name === config?.name);
    setSelectedDetail(exercise ?? {
      id: config?.exerciseId ?? `custom-${exerciseIndex}`,
      name: config?.name ?? 'Ćwiczenie',
      category: 'Core',
      equipment: 'Sprzęt zależny od wariantu ćwiczenia',
      level: 'Początkujący',
      image: '',
      description: 'Własne ćwiczenie dodane do tego planu treningowego.',
      steps: ['Ustaw się stabilnie i przygotuj potrzebny sprzęt.', 'Wykonuj ruch w kontrolowanym zakresie.', 'Zakończ serię przed utratą poprawnej techniki.'],
      primaryMuscles: ['Mięśnie zgodne z planem'],
      secondaryMuscles: ['Mięśnie stabilizujące'],
    });
  }

  function addSet(exerciseIndex: number) {
    updateDraft((current) => {
      const configs = [...current.exerciseConfigs];
      const previousSet = configs[exerciseIndex].sets[configs[exerciseIndex].sets.length - 1];
      configs[exerciseIndex] = {
        ...configs[exerciseIndex],
        sets: [...configs[exerciseIndex].sets, {
          weight: previousSet?.weight ?? '',
          reps: previousSet?.reps ?? '',
          previous: '—',
        }],
      };
      const statuses = current.setStatuses.map((exercise) => [...exercise]);
      statuses[exerciseIndex] = [...statuses[exerciseIndex], 'pending'];
      return { ...current, exerciseConfigs: configs, setStatuses: statuses };
    });
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    if ((exerciseConfigs[exerciseIndex]?.sets.length ?? 0) <= 1) return;
    updateDraft((current) => {
      const configs = [...current.exerciseConfigs];
      configs[exerciseIndex] = {
        ...configs[exerciseIndex],
        sets: configs[exerciseIndex].sets.filter((_, index) => index !== setIndex),
      };
      const statuses = current.setStatuses.map((exercise) => [...exercise]);
      statuses[exerciseIndex] = statuses[exerciseIndex].filter((_, index) => index !== setIndex);
      return { ...current, exerciseConfigs: configs, setStatuses: statuses };
    });
  }

  function updateSetValue(exerciseIndex: number, setIndex: number, field: 'weight' | 'reps', value: string) {
    updateDraft((current) => {
      const configs = [...current.exerciseConfigs];
      const sets = [...configs[exerciseIndex].sets];
      sets[setIndex] = { ...sets[setIndex], [field]: value };
      configs[exerciseIndex] = { ...configs[exerciseIndex], sets };
      return { ...current, exerciseConfigs: configs };
    });
  }

  function applyPreviousSet(exerciseIndex: number, setIndex: number, previousSet: WorkoutExerciseConfig['sets'][number]) {
    updateDraft((current) => {
      const configs = [...current.exerciseConfigs];
      const sets = [...configs[exerciseIndex].sets];
      const currentSet = sets[setIndex];
      sets[setIndex] = {
        ...currentSet,
        weight: previousSet.weight || currentSet.weight,
        reps: previousSet.reps || currentSet.reps,
      };
      configs[exerciseIndex] = { ...configs[exerciseIndex], sets };
      return { ...current, exerciseConfigs: configs };
    });
    setKeypadTarget(null);
  }

  function openKeypad(target: KeypadTarget) {
    setKeypadTarget(target);
    setKeypadValue(exerciseConfigs[target.exerciseIndex]?.sets[target.setIndex]?.[target.field] ?? '');
  }

  function pressKey(key: string) {
    if (!keypadTarget) return;
    setKeypadValue((current) => {
      if (key === '⌫') return current.slice(0, -1);
      if (key === '.' && (keypadTarget.field === 'reps' || current.includes('.'))) return current;
      return current.length < 7 ? `${current}${key}` : current;
    });
  }

  function saveKeypadValue() {
    if (!keypadTarget) return;
    updateSetValue(keypadTarget.exerciseIndex, keypadTarget.setIndex, keypadTarget.field, keypadValue);
    setKeypadTarget(null);
  }

  async function finishWorkout() {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    const exercisePerformance = exerciseConfigs.flatMap((exercise, exerciseIndex) => {
      const completedSets = exercise.sets.filter((_, setIndex) =>
        setStatuses[exerciseIndex]?.[setIndex] === 'completed');
      return completedSets.length > 0 ? [{ ...exercise, sets: completedSets }] : [];
    });
    const overlayFinished = new Promise<SaveOverlayResult>((resolve) => {
      saveOverlayFinished.current = resolve;
    });
    setSaveOverlay({
      items: buildSaveOverlayItems(exercisePerformance, exerciseConfigs, activePlan.name),
      status: 'saving',
    });
    try {
      await recordSession(
        { ...activePlan, exercises: sessionExerciseNames },
        completedExercises,
        Math.max(1, Math.round(elapsedSeconds / 60)),
        exercisePerformance,
        notes,
      );
      completedDraftPlanIds.current.add(activePlan.id);
      let draftCleanupMessage: string | null = null;
      try {
        await enqueueDraftStorageOperation(() => deleteStoredDraft(activePlan.id));
        setDraftStorageError(null);
      } catch (error) {
        console.error('Trening zapisano, ale nie udało się usunąć zapisanego szkicu.', error);
        draftCleanupMessage = 'Trening zapisano, ale nie udało się usunąć jego szkicu z pamięci urządzenia.';
      }
      // Clearing the draft re-renders this screen into its loading state, so wait for the animation first.
      setSaveOverlay((current) => (current ? { ...current, status: 'success' } : current));
      await overlayFinished;
      if (draftCleanupMessage) {
        if (Platform.OS === 'web') {
          if (typeof window !== 'undefined') window.alert(draftCleanupMessage);
        } else {
          Alert.alert('Trening zapisany', draftCleanupMessage);
        }
      }
      latestDraftToPersist.current = null;
      setDraftsByPlan((current) => {
        const { [activePlan.id]: _removedDraft, ...remainingDrafts } = current;
        return remainingDrafts;
      });
      setDraftLoadedPlanId(null);
      clearWorkoutTimerStorage(workoutStartKey, restDeadlineKey);
      activeWorkout.end(activePlan.id);
      allowExitRef.current = true;
      setAllowExit(true);
      disableWorkoutRemovalPrevention();
      router.replace('/training');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Nie udało się zapisać treningu.';
      setSaveOverlay((current) => (current ? { ...current, status: 'error' } : current));
      await overlayFinished;
      setSaveOverlay(null);
      setSaveError(message);
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(message);
      } else {
        Alert.alert('Błąd zapisu', message);
      }
    } finally {
      saveOverlayFinished.current = null;
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  function requestWorkoutExit() {
    confirmWorkoutExit(async () => {
      if (!await discardActiveWorkoutDraft()) return;
      clearWorkoutTimerStorage(workoutStartKey, restDeadlineKey);
      activeWorkout.end(activePlan.id);
      allowExitRef.current = true;
      setAllowExit(true);
      disableWorkoutRemovalPrevention();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/workout-flow');
      }
    });
  }

  function minimizeWorkout() {
    if (savingRef.current) return;
    activeWorkout.saveDraft(activePlan.id, draft);
    activeWorkout.minimize();
    disableWorkoutRemovalPrevention();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/training');
    }
  }

  if (isExercisePickerVisible) {
    return (
      <WorkoutScreen>
        <View style={StyleSheet.absoluteFill}>
          <ExercisePickerModal
            selectedExerciseIds={exerciseConfigs
              .map((config) => config.exerciseId ?? exerciseLibrary.find((exercise) => exercise.name === config.name)?.id)
              .filter((id): id is string => Boolean(id))}
            recentExerciseIds={recentExerciseIds}
            customExercises={customExercises}
            onClose={() => setIsExercisePickerVisible(false)}
            onSelect={addExercise}
            onAddCustomExercise={(exercise) => setCustomExercises((current) => [exercise, ...current])}
            onShowDetails={setSelectedDetail}
          />
          {selectedDetail && (
            <View className="absolute inset-0 bg-black/80" style={styles.detailOverlay}>
              <ExerciseDetailModal
                key={selectedDetail.id}
                exercise={selectedDetail}
                sessions={sessions}
                onClose={() => setSelectedDetail(null)}
              />
            </View>
          )}
        </View>
      </WorkoutScreen>
    );
  }

  return (
    <WorkoutScreen>
    <View className="min-w-0 flex-row items-center gap-3 px-5" style={styles.sessionHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zminimalizuj trening – będzie trwał w tle"
        onPress={minimizeWorkout}
        className="items-center justify-center rounded-full border border-lime-400/40 bg-black/35 active:opacity-75"
        style={styles.sessionBackButton}>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }}
          size={18}
          tintColor="#A3E635"
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Przerwij trening i usuń postęp"
        onPress={requestWorkoutExit}
        className="items-center justify-center rounded-full border border-white/15 bg-black/35 active:opacity-75"
        style={styles.sessionBackButton}>
        <SymbolView
          name={{ ios: 'xmark', android: 'close', web: 'close' }}
          size={14}
          tintColor="#9AA69F"
        />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text style={styles.sessionHeaderEyebrow}>
          TRENING W TOKU
        </Text>
        <Text style={styles.sessionHeaderVersion}>
          WERSJA 0.0.10
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zakończ i zapisz trening"
        accessibilityState={{ disabled: isSaving }}
        disabled={isSaving}
        onPress={finishWorkout}
        style={({ pressed }) => [
          styles.finishWorkoutButton,
          isSaving && styles.finishWorkoutButtonDisabled,
          pressed && !isSaving && styles.finishWorkoutButtonPressed,
        ]}>
        <LinearGradient
          colors={['#22C55E', '#A3E635']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.finishWorkoutGradient}>
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={16}
            tintColor="#06210D"
          />
          <Text style={styles.finishWorkoutText}>Zakończ</Text>
        </LinearGradient>
      </Pressable>
    </View>
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.keyboard}>
    <ScrollView
      className="min-w-0 flex-1"
      contentContainerStyle={[workoutStyles.scrollContent, styles.sessionScrollContent]}
      keyboardShouldPersistTaps="handled"
      onScroll={(event) => setScrollOffset(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}>
      {saveError ? (
        <Text accessibilityRole="alert" style={styles.saveError}>{saveError}</Text>
      ) : null}
      {draftStorageError ? (
        <Text accessibilityRole="alert" style={styles.saveError}>{draftStorageError}</Text>
      ) : null}
        <View style={styles.progressBoxWrap}>
          <WorkoutProgressBox
            exerciseStates={exerciseProgress}
            elapsedLabel={formatElapsed(elapsedSeconds)}
            restRemainingSeconds={restRemainingSeconds}
            restTotalSeconds={restTotalSeconds}
            onPrimaryPress={() => setRestTimer(getRestTimerRemaining() > 0 ? 0 : DEFAULT_REST_SECONDS)}
            onAddRest={() => setRestTimer(getRestTimerRemaining() + 15)}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              setRestCardBottom(y + height);
            }}
          />
        </View>
    <View className="mt-3 w-full min-w-0">
          <View className="mb-2 flex-row items-center" style={styles.heroEyebrow}>
            <View className="rounded-full bg-lime-400" style={styles.heroIndicator} />
            <Text style={styles.heroEyebrowText}>AKTYWNY PLAN</Text>
          </View>
          <Text className="w-full min-w-0 shrink" style={workoutStyles.sectionLabel} numberOfLines={2} ellipsizeMode="tail">
            {activePlan.focus}
          </Text>
          <Text className="w-full min-w-0 shrink" style={[workoutStyles.title, styles.title]} numberOfLines={2} ellipsizeMode="tail">
            {activePlan.name}
          </Text>
        </View>

        <View className="w-full min-w-0 flex-row items-center justify-between" style={styles.exerciseHeading}>
          <View className="min-w-0 flex-1 shrink">
            <Text style={styles.exerciseEyebrow}>PLAN SESJI</Text>
            <Text className="min-w-0 shrink" style={styles.exerciseTitle} numberOfLines={1} ellipsizeMode="tail">Ćwiczenia</Text>
          </View>
          <View className="shrink-0 items-end" style={styles.exerciseHeadingActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isEditingExercises }}
              onPress={() => setIsEditingExercises((current) => !current)}
              className="active:opacity-75"
              style={styles.editExercisesButton}>
              <Text style={styles.editExercisesButtonText}>{isEditingExercises ? 'GOTOWE' : 'EDYTUJ'}</Text>
            </Pressable>
            <View style={styles.exerciseCountBadge}>
              <Text style={styles.exerciseLabel}>{sessionExerciseNames.length} ćw.</Text>
            </View>
          </View>
        </View>
        {isEditingExercises && (
          <View style={styles.editExercisesActions}>
            <Text style={styles.dragHint}>Użyj strzałek, aby zmienić kolejność ćwiczeń.</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dodaj ćwiczenie do treningu"
              onPress={() => setIsExercisePickerVisible(true)}
              className="min-h-12 flex-row items-center justify-center rounded-2xl border border-lime-400/30 bg-lime-400/10 active:opacity-75"
              style={styles.addExerciseButton}>
              <Text style={styles.addExerciseButtonText}>＋ DODAJ ĆWICZENIE</Text>
            </Pressable>
          </View>
        )}
        <View className="w-full min-w-0" style={styles.exerciseList}>
          {exerciseConfigs.map((exerciseConfig, index) => {
            const exercise = exerciseConfig.name;
            const currentExerciseId = exerciseConfig.exerciseId
              ?? exerciseLibrary.find((item) => item.name === exercise)?.id
              ?? exerciseAliases[exercise];
            const labels = trackingLabelsFor(currentExerciseId);
            const previousByName = previousPerformanceByExercise.byName.get(exercise.trim().toLocaleLowerCase('pl-PL'));
            const previousById = currentExerciseId
              ? previousPerformanceByExercise.byId.get(currentExerciseId)
              : undefined;
            const previousSets = previousById
              ?? (currentExerciseId && previousByName?.exerciseId && previousByName.exerciseId !== currentExerciseId
                ? undefined
                : previousByName?.sets);
            const exerciseStatuses = setStatuses[index] ?? [];
            const isExpanded = expandedExerciseIndex === index;
            const isExerciseCompleted = areAllSetsCompleted(exerciseStatuses);
            return (
              <ObsidianCard
                key={`${activePlan.id}-${index}`}
                highlighted={isExpanded}
                contentStyle={styles.exerciseCardContent}>
                <View className="w-full min-w-0 flex-row items-center overflow-hidden" style={styles.exerciseHeader}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Szczegóły ćwiczenia: ${exercise}`}
                    onPress={() => openExerciseDetails(index)}
                    className="shrink-0 active:opacity-75"
                    style={[styles.exerciseNumber, isExpanded && styles.exerciseNumberActive, isExerciseCompleted && styles.exerciseNumberDone]}>
                    <Text style={[styles.exerciseNumberText, isExpanded && styles.exerciseNumberTextActive, isExerciseCompleted && styles.exerciseNumberTextDone]}>
                      {String(index + 1).padStart(2, '0')}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Pokaż szczegóły ćwiczenia ${exercise}${isExerciseCompleted ? ', ukończone' : ''}`}
                    onPress={() => openExerciseDetails(index)}
                    className="min-w-0 flex-1 shrink overflow-hidden active:opacity-75"
                    style={styles.exerciseCopy}>
                    <Text className="w-full min-w-0 shrink" style={styles.exerciseName} numberOfLines={2} ellipsizeMode="tail" maxFontSizeMultiplier={1.15}>
                      {exercise}
                    </Text>
                    <View className="min-w-0 flex-row flex-wrap items-center" style={styles.exerciseSummary}>
                      <View className="shrink-0 flex-row" style={styles.setDots}>
                        {exerciseStatuses.map((status, setIndex) => (
                          <View
                            key={`${exercise}-${setIndex}`}
                            style={[
                              styles.setDot,
                              status === 'completed' && styles.setDotCompleted,
                            ]}
                          />
                        ))}
                      </View>
                      <Text className="min-w-0 shrink" style={styles.exerciseSubtext} numberOfLines={1} ellipsizeMode="tail">
                        {exerciseStatuses.filter((status) => status === 'completed').length}/{exerciseStatuses.length} serie
                      </Text>
                      {isExerciseCompleted ? (
                        <View style={styles.exerciseCompletedBadge}>
                          <Text accessibilityLabel="Ćwiczenie ukończone" style={styles.exerciseCompletedLabel}>UKOŃCZONE ✓</Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                  {isEditingExercises && (
                    <View style={styles.moveExerciseActions}>
                      {index > 0 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Przenieś ${exercise} wyżej`}
                          onPress={() => moveExercise(index, -1)}
                          className="items-center justify-center rounded-xl border border-lime-400/25 bg-lime-400/10 active:opacity-70"
                          style={styles.moveExerciseButton}>
                          <Text style={styles.moveExerciseArrow}>↑</Text>
                        </Pressable>
                      )}
                      {index < exerciseConfigs.length - 1 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Przenieś ${exercise} niżej`}
                          onPress={() => moveExercise(index, 1)}
                          className="items-center justify-center rounded-xl border border-lime-400/25 bg-lime-400/10 active:opacity-70"
                          style={styles.moveExerciseButton}>
                          <Text style={styles.moveExerciseArrow}>↓</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${exercise}, ${isExpanded ? 'zwiń' : 'rozwiń'} serie`}
                    accessibilityState={{ expanded: isExpanded }}
                    onPress={() => toggleExercise(index)}
                    className="shrink-0 active:opacity-75"
                    style={[styles.expandButton, isExpanded && styles.expandButtonActive]}>
                    <Text style={[styles.expandArrow, isExpanded && styles.expandArrowActive]}>
                      {isExpanded ? '−' : '+'}
                    </Text>
                  </Pressable>
                  {isEditingExercises && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Usuń ćwiczenie ${exercise}`}
                      onPress={() => removeExercise(index)}
                      className="shrink-0 items-center justify-center rounded-full bg-red-500/15 active:opacity-70"
                      style={styles.removeExerciseButton}>
                      <Text style={styles.removeExerciseText}>×</Text>
                    </Pressable>
                  )}
                </View>
                {isExpanded && (
                  <View>
                    <View style={styles.setList}>
                    {exerciseStatuses.map((status, setIndex) => {
                      const previousSet = previousSets?.[setIndex];
                      const previousValue = previousSet
                        ? [labels.weight && previousSet.weight && `${previousSet.weight} ${labels.weight.toLowerCase()}`,
                            previousSet.reps && `${previousSet.reps} ${labels.reps.toLowerCase()}`]
                          .filter(Boolean)
                          .join(' × ')
                        : '';
                      return (
                      <View
                        key={`${exercise}-set-${setIndex}`}
                        className="overflow-hidden rounded-2xl"
                        style={[styles.setRow, setIndex === exerciseStatuses.length - 1 && styles.setRowLast]}>
                        <LinearGradient
                          colors={seriesRowGradient}
                          style={[StyleSheet.absoluteFill, styles.setRowGradient]}
                        />
                        <View className="min-w-0 flex-row items-center justify-between">
                          <Text style={styles.setName}>SERIA {String(setIndex + 1).padStart(2, '0')}</Text>
                          {previousSet && previousValue ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Uzupełnij serię ${setIndex + 1} ostatnim wynikiem: ${previousValue}`}
                              accessibilityHint="Skopiuje poprzedni ciężar i liczbę powtórzeń do tej serii."
                              onPress={() => applyPreviousSet(index, setIndex, previousSet)}
                              hitSlop={8}
                              style={styles.previousButton}>
                              <Text style={styles.previousValue} numberOfLines={1}>
                                OSTATNIO · {previousValue} · UŻYJ
                              </Text>
                            </Pressable>
                          ) : (
                            <Text style={styles.previousValue} numberOfLines={1}>OSTATNIO · —</Text>
                          )}
                        </View>
                        <View className="min-w-0 flex-row items-end" style={styles.setEditRow}>
                          {labels.weight !== null && <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${labels.weightKeypad}, seria ${setIndex + 1}, obecnie ${exerciseConfig?.sets[setIndex]?.weight || '—'}`}
                            onPress={() => openKeypad({ exerciseIndex: index, setIndex, field: 'weight' })}
                            className="min-w-0 flex-1 active:opacity-75"
                            style={styles.valueButton}>
                            <LinearGradient
                              colors={seriesFieldGradient}
                              style={[StyleSheet.absoluteFill, styles.valueButtonGradient]}
                            />
                            <Text style={styles.valueLabel}>{labels.weight}</Text>
                            <Text style={styles.valueText} numberOfLines={1}>{exerciseConfig?.sets[setIndex]?.weight || '—'}</Text>
                          </Pressable>}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${labels.repsKeypad}, seria ${setIndex + 1}, obecnie ${exerciseConfig?.sets[setIndex]?.reps || '—'}`}
                            onPress={() => openKeypad({ exerciseIndex: index, setIndex, field: 'reps' })}
                            className="min-w-0 flex-1 active:opacity-75"
                            style={styles.valueButton}>
                            <LinearGradient
                              colors={seriesFieldGradient}
                              style={[StyleSheet.absoluteFill, styles.valueButtonGradient]}
                            />
                            <Text style={styles.valueLabel}>{labels.reps}</Text>
                            <Text style={styles.valueText} numberOfLines={1}>{exerciseConfig?.sets[setIndex]?.reps || '—'}</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={`Seria ${setIndex + 1}: ${status === 'completed' ? 'wykonana' : 'niewykonana'}`}
                            accessibilityState={{ checked: status === 'completed' }}
                            onPress={() => toggleSetCompleted(index, setIndex)}
                            className="active:opacity-75"
                            style={[
                              styles.statusButton,
                              status === 'completed' && styles.statusButtonCompleted,
                            ]}>
                            <Text style={[styles.statusButtonText, status === 'completed' && styles.statusTextActive]}>
                              {status === 'completed' ? '✓' : ''}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Usuń serię ${setIndex + 1}`}
                            disabled={exerciseStatuses.length <= 1}
                            onPress={() => removeSet(index, setIndex)}
                            className="active:opacity-75"
                            style={[styles.deleteSetButton, exerciseStatuses.length <= 1 && styles.disabledDeleteSetButton]}>
                            <Text style={styles.deleteSetText}>−</Text>
                          </Pressable>
                        </View>
                      </View>
                      );
                    })}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Dodaj serię do ${exercise}`}
                      onPress={() => addSet(index)}
                      className="mb-3 mt-2 flex-row items-center justify-center active:opacity-75"
                      style={styles.addSetButton}>
                      <Text style={styles.addSetText}>＋ DODAJ SERIĘ</Text>
                    </Pressable>
                    </View>
                  </View>
                )}
              </ObsidianCard>
            );
          })}
        </View>
        <View style={styles.notesSection}>
          <Text style={styles.exerciseEyebrow}>NOTATKI DO TRENINGU</Text>
          <TextInput
            accessibilityLabel="Notatki do treningu"
            value={notes}
            onChangeText={(value) => updateDraft((current) => ({ ...current, notes: value }))}
            placeholder="Jak się czujesz? Zapisz uwagi do sesji..."
            placeholderTextColor="#778177"
            multiline
            textAlignVertical="top"
            className="rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-100"
            style={styles.notesInput}
          />
        </View>
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pokaż anatomię i analizę mięśni"
        onPress={openMuscleSheet}
        className="items-center justify-center rounded-full active:opacity-80"
        style={[styles.muscleSheetFab, seriesButtonGlow, showMiniRestTimer && styles.muscleSheetFabAboveRest]}>
        <SymbolView
          name={{ ios: 'figure.strengthtraining.traditional', android: 'fitness_center', web: 'fitness_center' }}
          size={25}
          tintColor={workoutColors.neon}
        />
      </Pressable>
      {showMiniRestTimer && (
        <WorkoutRestBar
          doneCount={completedExercises}
          totalCount={exerciseConfigs.length}
          restRemainingSeconds={restRemainingSeconds}
          restTotalSeconds={restTotalSeconds}
          onPrimaryPress={() => setRestTimer(getRestTimerRemaining() > 0 ? 0 : DEFAULT_REST_SECONDS)}
          onAddRest={() => setRestTimer(getRestTimerRemaining() + 15)}
          style={[styles.miniRestTimer, seriesButtonGlow]}
        />
      )}
      </KeyboardAvoidingView>
      {isMuscleSheetOpen ? (
        <GestureHandlerRootView style={styles.muscleSheetOverlay}>
          <Animated.View
            pointerEvents="none"
            style={[styles.muscleSheetBackdrop, muscleSheetBackdropStyle]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zamknij analizę mięśni"
            onPress={closeMuscleSheet}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View style={[styles.muscleSheet, muscleSheetAnimatedStyle]}>
            {Platform.OS === 'web' ? (
              muscleSheetHeaderContent
            ) : (
              <GestureDetector gesture={muscleSheetHeaderPan}>
                {muscleSheetHeaderContent}
              </GestureDetector>
            )}
            {Platform.OS === 'web' ? (
              <ScrollView
                style={styles.muscleSheetScroll}
                contentContainerStyle={styles.muscleSheetScrollContent}
                showsVerticalScrollIndicator={false}>
                {muscleSheetContent}
              </ScrollView>
            ) : (
              <GestureDetector gesture={Gesture.Simultaneous(muscleSheetContentPan, muscleSheetNativeScroll)}>
                <Animated.ScrollView
                  onScroll={muscleSheetScrollHandler}
                  scrollEventThrottle={16}
                  style={styles.muscleSheetScroll}
                  contentContainerStyle={styles.muscleSheetScrollContent}
                  showsVerticalScrollIndicator={false}>
                  {muscleSheetContent}
                </Animated.ScrollView>
              </GestureDetector>
            )}
          </Animated.View>
        </GestureHandlerRootView>
      ) : null}
      {selectedDetail && (
        <View className="absolute inset-0 bg-black/80" style={styles.detailOverlay}>
          <ExerciseDetailModal
            exercise={selectedDetail}
            sessions={sessions}
            onClose={() => setSelectedDetail(null)}
          />
        </View>
      )}
      {keypadTarget && (
        <View className="absolute inset-0 justify-end bg-black/75" style={styles.keypadOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zamknij klawiaturę bez zapisywania"
            onPress={() => setKeypadTarget(null)}
            style={StyleSheet.absoluteFill}
          />
          <View className="rounded-t-3xl border border-zinc-700 bg-zinc-900" style={styles.keypadSheet}>
            <View className="mb-4 flex-row items-center justify-between">
              <View>
                <Text style={styles.keypadEyebrow}>{sessionExerciseNames[keypadTarget.exerciseIndex]}</Text>
                <Text style={styles.keypadTitle}>
                  SERIA {String(keypadTarget.setIndex + 1).padStart(2, '0')} · {keypadTarget.field === 'weight' ? keypadLabels.weightKeypad : keypadLabels.repsKeypad}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Anuluj edycję"
                onPress={() => setKeypadTarget(null)}
                className="h-11 w-11 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 active:opacity-75">
                <Text style={styles.keypadClose}>×</Text>
              </Pressable>
            </View>
            <View className="mb-4 items-center justify-center rounded-2xl border border-lime-400/25 bg-zinc-950" style={styles.keypadDisplay}>
              <Text style={styles.keypadValue}>{keypadValue || '0'}</Text>
            </View>
            <View style={styles.keypadGrid}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((key) => {
                const decimalDisabled = key === '.' && keypadTarget.field === 'reps';
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={key === '⌫' ? 'Usuń ostatnią cyfrę' : key === '.' ? 'Separator dziesiętny' : key}
                    disabled={decimalDisabled}
                    onPress={() => pressKey(key)}
                    className="items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-800 active:opacity-70"
                    style={[styles.keypadKey, decimalDisabled && styles.keypadKeyDisabled]}>
                    <Text style={styles.keypadKeyText}>{key}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zapisz wartość serii"
              onPress={saveKeypadValue}
              className="mt-4 min-h-14 items-center justify-center rounded-2xl bg-lime-400 active:opacity-80"
              style={styles.keypadSave}>
              <Text style={styles.keypadSaveText}>ZAPISZ WARTOŚĆ</Text>
            </Pressable>
          </View>
        </View>
      )}
      {saveOverlay ? (
        <WorkoutSaveOverlay
          items={saveOverlay.items}
          status={saveOverlay.status}
          onFinished={(result) => saveOverlayFinished.current?.(result)}
        />
      ) : null}
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  exerciseNumberTextDone: {
    color: '#06210D',
  },
  exerciseNumberDone: {
    backgroundColor: '#A3E635',
    borderColor: '#A3E635',
  },
  keyboard: {
    flex: 1,
  },
  sessionHeader: {
    minHeight: 62,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  sessionBackButton: {
    width: 38,
    height: 38,
  },
  sessionHeaderEyebrow: {
    color: '#A3E635',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  sessionHeaderVersion: {
    color: '#9AA69F',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 3,
  },
  title: {
    color: '#F5F7F6',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -1.05,
    lineHeight: 39,
    marginTop: 5,
  },
  heroEyebrow: {
    gap: 8,
  },
  heroIndicator: {
    height: 7,
    width: 7,
  },
  heroEyebrowText: {
    color: '#A3E635',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.7,
  },
  sessionScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 176,
  },
  sessionActionBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 8,
  },
  sessionTimerPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  sessionTimerText: {
    color: '#F5F7F6',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    fontWeight: '800',
  },
  progressBoxWrap: {
    marginTop: 4,
  },
  finishWorkoutText: {
    color: '#06210D',
    fontSize: 14,
    fontWeight: '900',
  },
  finishWorkoutButton: {
    borderRadius: 999,
    height: 44,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 6px 18px rgba(34, 197, 94, 0.24)' },
      default: { elevation: 5 },
    }),
  },
  finishWorkoutGradient: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  finishWorkoutButtonDisabled: {
    opacity: 0.55,
  },
  finishWorkoutButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }],
  },
  saveError: {
    color: '#FCA5A5',
    fontSize: 12,
    lineHeight: 18,
    marginHorizontal: 22,
    marginTop: 8,
    textAlign: 'center',
  },
  timerIndicator: {
    backgroundColor: workoutColors.neon,
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  muscleSheetFab: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(163,230,53,0.35)',
    borderRadius: 28,
    borderWidth: 1,
    bottom: 20,
    height: 56,
    justifyContent: 'center',
    left: 20,
    position: 'absolute',
    width: 56,
    zIndex: 25,
  },
  muscleSheetFabAboveRest: {
    bottom: 92,
  },
  muscleSheetOverlay: {
    alignItems: 'stretch',
    bottom: 0,
    elevation: 50,
    justifyContent: 'flex-end',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 50,
  },
  muscleSheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  muscleSheet: {
    backgroundColor: '#080B09',
    borderColor: '#252D27',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    height: '85%',
    maxWidth: 560,
    paddingHorizontal: 16,
    paddingBottom: 12,
    width: '100%',
    alignSelf: 'center',
  },
  muscleSheetHandle: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  muscleSheetGrabber: {
    backgroundColor: '#3B443D',
    borderRadius: 99,
    height: 4,
    width: 48,
  },
  muscleSheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  muscleSheetTitle: {
    color: workoutColors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  muscleSheetClose: {
    alignItems: 'center',
    backgroundColor: workoutColors.surface,
    borderColor: workoutColors.border,
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  muscleSheetScroll: {
    flex: 1,
  },
  muscleSheetScrollContent: {
    paddingBottom: 24,
  },
  exerciseHeading: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    marginTop: 22,
    paddingHorizontal: 2,
  },
  exerciseHeadingActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  exerciseEyebrow: {
    color: '#9AA69F',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.55,
    marginBottom: 4,
  },
  exerciseTitle: {
    color: workoutColors.text,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  exerciseCountBadge: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  editExercisesButton: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  editExercisesButtonText: {
    color: workoutColors.neon,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  editExercisesActions: {
    gap: 10,
    marginBottom: 14,
  },
  dragHint: {
    color: '#A3AEA3',
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 2,
  },
  addExerciseButton: {
    minHeight: 48,
  },
  addExerciseButtonText: {
    color: workoutColors.neon,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  exerciseLabel: {
    color: '#9AA69F',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  exerciseList: {
    gap: 10,
  },
  exerciseCardContent: {
    position: 'relative',
  },
  exerciseHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 72,
    paddingLeft: 14,
    paddingRight: 12,
    paddingVertical: 13,
  },
  exerciseNumber: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(163,230,53,0.30)',
    borderRadius: 13,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    marginRight: 12,
    width: 40,
  },
  exerciseNumberActive: {
    borderColor: 'rgba(163,230,53,0.65)',
  },
  exerciseNumberText: {
    color: '#A3E635',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
  },
  exerciseNumberTextActive: {
    color: '#BEF264',
  },
  exerciseCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 11,
  },
  moveExerciseActions: {
    alignItems: 'center',
    gap: 5,
    marginLeft: 4,
  },
  moveExerciseButton: {
    height: 32,
    width: 34,
  },
  moveExerciseArrow: {
    color: workoutColors.neon,
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 22,
  },
  exerciseName: {
    color: '#F5F7F6',
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19,
  },
  exerciseSummary: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
    marginTop: 6,
  },
  setDots: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
    width: 72,
  },
  setDot: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 3,
    flex: 1,
    height: 5,
  },
  setDotCompleted: {
    backgroundColor: '#4ADE80',
  },
  exerciseSubtext: {
    color: '#8A948C',
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  exerciseCompletedLabel: {
    color: '#D9F99D',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  exerciseCompletedBadge: {
    backgroundColor: 'rgba(163,230,53,0.14)',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  expandButton: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 13,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  expandButtonActive: {
    borderColor: 'rgba(163,230,53,0.45)',
  },
  expandArrow: {
    color: '#C9D1CB',
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 26,
  },
  expandArrowActive: {
    color: '#A3E635',
  },
  removeExerciseButton: {
    height: 38,
    marginLeft: 8,
    width: 38,
  },
  removeExerciseText: {
    color: '#FCA5A5',
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 28,
    marginTop: -2,
  },
  setList: {
    borderTopColor: 'rgba(255,255,255,0.08)',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  setRow: {
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    marginBottom: 8,
    padding: 10,
  },
  setRowLast: {
    marginBottom: 0,
  },
  setRowGradient: {
    borderRadius: 15,
    pointerEvents: 'none',
  },
  setName: {
    color: '#8A948C',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1,
  },
  previousValue: {
    color: '#83F3C0',
    flexShrink: 1,
    fontSize: 9,
    fontWeight: '700',
  },
  previousButton: {
    alignItems: 'flex-end',
    flexShrink: 1,
    marginLeft: 8,
  },
  setEditRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  valueButton: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    height: 44,
    justifyContent: 'center',
    minWidth: 0,
    overflow: 'hidden',
    paddingHorizontal: 8,
  },
  valueButtonGradient: {
    borderRadius: 12,
    pointerEvents: 'none',
  },
  valueLabel: {
    color: '#7F8983',
    fontSize: 10,
    fontWeight: '700',
  },
  valueText: {
    color: '#F5F7F6',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
  },
  setActions: {
    flexDirection: 'row',
    gap: 8,
    marginLeft: 12,
  },
  statusButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 22,
    borderWidth: 2,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  statusButtonCompleted: {
    backgroundColor: '#A3E635',
    borderColor: '#A3E635',
  },
  statusButtonText: {
    color: '#5D665F',
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 22,
  },
  statusTextActive: {
    color: '#06210D',
  },
  deleteSetButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(248,113,113,0.06)',
    borderColor: 'rgba(248,113,113,0.3)',
    borderRadius: 12,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 34,
  },
  disabledDeleteSetButton: {
    opacity: 0.4,
  },
  deleteSetText: {
    color: '#FF8888',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  addSetButton: {
    alignItems: 'center',
    borderColor: 'rgba(163,230,53,0.40)',
    borderRadius: 14,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 48,
  },
  addSetText: {
    color: '#A3E635',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  restCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 26,
    borderWidth: 1,
    gap: 16,
    marginTop: 14,
    overflow: 'hidden',
    padding: 18,
    ...Platform.select({
      web: { boxShadow: '0 8px 24px rgba(0,0,0,0.24)' },
      default: {
        elevation: 4,
        shadowColor: '#000000',
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 5 },
      },
    }),
  },
  restCardContent: {
    position: 'relative',
    zIndex: 1,
  },
  restHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  restHint: {
    color: '#9AA69F',
    flexShrink: 1,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.9,
    textAlign: 'right',
  },
  startSeriesPressable: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    overflow: 'hidden',
  },
  startSeriesButton: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    flexDirection: 'row',
    gap: 11,
    justifyContent: 'center',
    minHeight: 58,
    paddingHorizontal: 12,
    width: '100%',
  },
  stopRestButton: {
    borderColor: 'rgba(163,230,53,0.38)',
    borderWidth: 1,
    shadowOpacity: 0,
  },
  startSeriesIcon: {
    color: '#11160C',
    fontSize: 17,
    fontWeight: '900',
  },
  startSeriesText: {
    color: '#07150C',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  stopRestText: {
    color: '#C7FF74',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  addRestTimeButton: {
    alignItems: 'center',
    borderColor: 'rgba(237, 247, 239, 0.15)',
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 52,
    minWidth: 62,
    paddingHorizontal: 10,
  },
  addRestTimeText: {
    color: '#C4D0C4',
    fontSize: 11,
    fontWeight: '800',
  },
  miniRestTimer: {
    bottom: 16,
    elevation: 14,
    left: 14,
    position: 'absolute',
    right: 14,
    zIndex: 15,
  },
  restEyebrow: {
    color: '#9AA69F',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  restTime: {
    color: '#F5F7F6',
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
    marginTop: 4,
  },
  restActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  notesSection: {
    marginTop: 24,
  },
  notesInput: {
    borderColor: workoutColors.border,
    borderRadius: 18,
    borderWidth: 1,
    color: workoutColors.text,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 11,
    minHeight: 108,
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  detailOverlay: {
    backgroundColor: 'rgba(0,0,0,0.82)',
    bottom: 0,
    elevation: 30,
    left: 0,
    padding: 8,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 30,
  },
  keypadOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.76)',
    bottom: 0,
    elevation: 40,
    justifyContent: 'flex-end',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 40,
  },
  keypadSheet: {
    alignSelf: 'stretch',
    borderColor: 'rgba(237,247,239,0.16)',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxWidth: 560,
    paddingHorizontal: 20,
    paddingTop: 21,
    paddingBottom: 18,
    width: '100%',
  },
  keypadEyebrow: {
    color: '#A9B3A7',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    maxWidth: 235,
  },
  keypadTitle: {
    color: workoutColors.neon,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.75,
    marginTop: 5,
  },
  keypadClose: {
    color: workoutColors.text,
    fontSize: 24,
    lineHeight: 27,
  },
  keypadDisplay: {
    borderColor: 'rgba(198,255,72,0.3)',
    borderRadius: 16,
    borderWidth: 1,
    minHeight: 66,
  },
  keypadValue: {
    color: workoutColors.text,
    fontSize: 30,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
  },
  keypadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  keypadKey: {
    alignItems: 'center',
    borderColor: 'rgba(237,247,239,0.12)',
    borderRadius: 13,
    borderWidth: 1,
    flexBasis: '31%',
    flexGrow: 1,
    justifyContent: 'center',
    minHeight: 49,
  },
  keypadKeyDisabled: {
    opacity: 0.35,
  },
  keypadKeyText: {
    color: workoutColors.text,
    fontSize: 19,
    fontWeight: '800',
  },
  keypadSave: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
  },
  keypadSaveText: {
    color: '#11160C',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  missingPlan: {
    padding: 22,
  },
  missingTitle: {
    color: workoutColors.text,
    fontSize: 23,
    fontWeight: '800',
  },
  missingButton: {
    marginTop: 24,
  },
});

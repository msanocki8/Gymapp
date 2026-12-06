import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { formatKcal } from '@/components/diet/diet-summary-card';
import { DietHeader, dietUi } from '@/components/diet/diet-ui';
import { OnboardingHeader } from '@/components/onboarding-header';
import { ObsidianCard } from '@/components/obsidian-card';
import { WorkoutButton, WorkoutScreen } from '@/components/workout-ui';
import { useAuth } from '@/hooks/use-auth';
import { saveProfile } from '@/hooks/use-diet';
import {
  activityFromWeeklyGoal,
  calculateBmr,
  calculateTargets,
  calculateTdee,
  type ActivityLevel,
  type DietGoal,
  type DietProfileInput,
  type Sex,
} from '@/lib/nutrition';
import {
  DEFAULT_PACE,
  PACE_LABELS,
  PACE_OPTIONS,
  dailyKcalDelta,
  formatPace,
  formatTargetDate,
  isAggressivePace,
  kcalForPace,
  weeksToTarget,
  withPace,
} from '@/lib/weight-pace';
import { loadDietProfile } from '@/services/diet-repository';

type CrossPlatformShadow = ViewStyle & { boxShadow?: string };

function errorMessage(reason: unknown, fallback: string) {
  if (reason instanceof Error) return reason.message || fallback;
  if (
    typeof reason === 'object'
    && reason !== null
    && 'message' in reason
    && typeof reason.message === 'string'
  ) {
    return reason.message || fallback;
  }
  return fallback;
}

const GOALS: { key: DietGoal; label: string; hint: string; icon: string }[] = [
  { key: 'cut', label: 'Redukcja', hint: '−15 % kcal', icon: 'M12 5v14M6 13l6 6 6-6' },
  { key: 'maintain', label: 'Utrzymanie', hint: '= TDEE', icon: 'M5 9h14M5 15h14' },
  { key: 'bulk', label: 'Masa', hint: '+10 % kcal', icon: 'M12 19V5M6 11l6-6 6 6' },
];

const ACTIVITIES: { key: ActivityLevel; label: string; hint: string; factor: string; level: number }[] = [
  { key: 'sedentary', label: 'Siedzący tryb', hint: 'praca przy biurku, bez treningów', factor: '×1,2', level: 1 },
  { key: 'light', label: 'Lekka', hint: '1–2 treningi w tygodniu', factor: '×1,375', level: 2 },
  { key: 'moderate', label: 'Średnia', hint: '3–4 treningi w tygodniu', factor: '×1,55', level: 3 },
  { key: 'active', label: 'Duża', hint: '5–6 treningów w tygodniu', factor: '×1,725', level: 4 },
  { key: 'very_active', label: 'Bardzo duża', hint: 'praca fizyczna + treningi', factor: '×1,9', level: 5 },
];

const GOAL_DELTA: Record<DietGoal, string> = { cut: '−15 %', maintain: '±0', bulk: '+10 %' };
const GOAL_WORD: Record<DietGoal, string> = { cut: 'redukcja', maintain: 'utrzymanie', bulk: 'masa' };

const tileGlow: CrossPlatformShadow = Platform.select<CrossPlatformShadow>({
  web: { boxShadow: '0 0 16px rgba(163, 230, 53, 0.18)' },
  default: { elevation: 4, shadowColor: '#A3E635', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.2, shadowRadius: 10 },
}) ?? {};

const lipShadow: CrossPlatformShadow = Platform.select<CrossPlatformShadow>({
  web: { boxShadow: '0 12px 26px rgba(0, 0, 0, 0.6)' },
  default: { elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.6, shadowRadius: 18 },
}) ?? {};

function toNumber(text: string) {
  const value = Number(text.replace(',', '.').trim());
  return text.trim() === '' || !Number.isFinite(value) ? null : value;
}

function formatInput(value: number) {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Licznik: duża liczba (można wpisać) + przyciski −/+. */
function Stepper({
  label,
  unit,
  value,
  onChange,
  step,
  min,
  max,
  wholeNumbers = false,
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (text: string) => void;
  step: number;
  min: number;
  max: number;
  wholeNumbers?: boolean;
}) {
  const current = toNumber(value);
  const bump = (direction: 1 | -1) => {
    const initial = current ?? (min + max) / 2;
    const base = wholeNumbers ? Math.round(initial) : initial;
    onChange(formatInput(Math.min(max, Math.max(min, base + direction * step))));
  };
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperValueRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType={wholeNumbers ? 'number-pad' : 'decimal-pad'}
          selectTextOnFocus
          maxLength={5}
          placeholder="–"
          placeholderTextColor="#4B544D"
          selectionColor="#A3E635"
          accessibilityLabel={label}
          style={styles.stepperInput}
        />
        {unit ? <Text style={styles.stepperUnit}>{unit}</Text> : null}
      </View>
      <View style={styles.stepperButtons}>
        {([-1, 1] as const).map((direction) => (
          <Pressable
            key={direction}
            accessibilityRole="button"
            accessibilityLabel={`${label} ${direction > 0 ? 'więcej' : 'mniej'}`}
            hitSlop={4}
            onPressIn={(event) => event.stopPropagation()}
            onPress={(event) => {
              event.stopPropagation();
              bump(direction);
              Keyboard.dismiss();
            }}
            style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed]}>
            <Text style={styles.stepperButtonText}>{direction > 0 ? '+' : '−'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function LevelBars({ level }: { level: number }) {
  return (
    <View style={styles.bars}>
      {[1, 2, 3, 4, 5].map((bar) => (
        <View key={bar} style={[styles.bar, { height: 2 + bar * 4 }, bar <= level && styles.barOn]} />
      ))}
    </View>
  );
}

const THUMB = 26;

/** Suwak tempa: kilka stopni, przeciąganie albo stuknięcie. */
function PaceSlider({ options, value, onChange }: { options: number[]; value: number; onChange: (pace: number) => void }) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.indexOf(value));
  const step = options.length > 1 ? width / (options.length - 1) : 0;

  const pick = (event: GestureResponderEvent) => {
    if (!width) return;
    const next = Math.round(Math.min(width, Math.max(0, event.nativeEvent.locationX - THUMB / 2)) / step);
    if (options[next] !== undefined && options[next] !== value) onChange(options[next]);
  };

  return (
    <View>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel="Tempo zmiany wagi"
        accessibilityValue={{ text: formatPace(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const next = options[index + (event.nativeEvent.actionName === 'increment' ? 1 : -1)];
          if (next !== undefined) onChange(next);
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        style={styles.sliderHit}>
        <View pointerEvents="none" style={styles.sliderTrackWrap} onLayout={(event) => setWidth(event.nativeEvent.layout.width - THUMB)}>
          <View style={styles.sliderTrack}>
            <LinearGradient
              colors={['#22C55E', '#A3E635']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.sliderFill, { width: index * step }]}
            />
          </View>
          {options.map((option, i) => (
            <View key={option} style={[styles.sliderStop, { left: i * step + THUMB / 2 - 5 }, i <= index && styles.sliderStopOn]} />
          ))}
          <View style={[styles.sliderThumb, { left: index * step }]} />
        </View>
      </View>
      <View style={styles.sliderTicks}>
        {options.map((option) => (
          <Pressable key={option} hitSlop={6} onPress={() => onChange(option)} style={styles.sliderTick}>
            <Text style={[styles.sliderTickText, option === value && styles.sliderTickTextOn]}>{String(option).replace('.', ',')}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function DietProfile({ onboarding }: {
  onboarding?: {
    onComplete: () => Promise<void>;
    onBack: () => void;
    initialProfile?: DietProfileInput;
    startAtGoal?: boolean;
    step?: number;
    totalSteps?: number;
  };
}) {
  const router = useRouter();
  const { user, weeklyWorkoutGoal } = useAuth();
  const userId = user?.id ?? null;
  const suggestedActivity = activityFromWeeklyGoal(weeklyWorkoutGoal);

  const [loading, setLoading] = useState(true);
  const [sex, setSex] = useState<Sex | null>(onboarding?.initialProfile?.sex ?? (onboarding ? null : 'male'));
  const [showNutritionGoal, setShowNutritionGoal] = useState(onboarding?.startAtGoal ?? false);
  const showingBody = !onboarding || !showNutritionGoal;
  const showingGoal = !onboarding || showNutritionGoal;
  const [age, setAge] = useState(onboarding?.initialProfile ? String(onboarding.initialProfile.age) : '');
  const [height, setHeight] = useState(onboarding?.initialProfile ? formatInput(onboarding.initialProfile.heightCm) : '');
  const [weight, setWeight] = useState(onboarding?.initialProfile ? formatInput(onboarding.initialProfile.weightKg) : '');
  const [targetWeight, setTargetWeight] = useState('');
  const [activity, setActivity] = useState<ActivityLevel>(onboarding?.initialProfile?.activity ?? suggestedActivity);
  const [goal, setGoal] = useState<DietGoal>(onboarding?.initialProfile?.goal ?? 'maintain');
  const [pace, setPace] = useState<number | null>(null);
  const [manualKcal, setManualKcal] = useState('');
  const [editingKcal, setEditingKcal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipError, setSkipError] = useState<string | null>(null);
  const [bodySubmitted, setBodySubmitted] = useState(false);

  useEffect(() => {
    if (!userId) return;
    loadDietProfile(userId)
      .then((profile) => {
        if (!profile) return;
        if (!onboarding?.initialProfile) {
          setSex(profile.sex);
          setAge(String(profile.age));
          setHeight(formatInput(profile.heightCm));
          setWeight(formatInput(profile.weightKg));
          setActivity(profile.activity);
        }
        setGoal(profile.goal);
        if (profile.weeklyPaceKg) setPace(profile.weeklyPaceKg);
        if (profile.targetWeightKg) setTargetWeight(formatInput(profile.targetWeightKg));
        if (profile.kcalTarget) {
          setManualKcal(String(profile.kcalTarget));
          setEditingKcal(true);
        }
      })
      .catch((reason: unknown) => setError(errorMessage(reason, 'Nie udało się wczytać profilu.')))
      .finally(() => setLoading(false));
  }, [onboarding?.initialProfile, userId]);

  const ageValue = toNumber(age);
  const heightValue = toNumber(height);
  const weightValue = toNumber(weight);
  const targetValue = onboarding && goal === 'maintain' ? null : toNumber(targetWeight);
  const kcalValue = toNumber(manualKcal);

  const paceOptions = goal === 'maintain' ? null : PACE_OPTIONS[goal];
  const activePace = paceOptions ? (pace !== null && paceOptions.includes(pace) ? pace : DEFAULT_PACE[goal as 'cut' | 'bulk']) : null;

  const targetValid =
    targetValue === null ||
    (targetValue >= 30 && targetValue <= 300 &&
      (goal !== 'cut' || weightValue === null || targetValue < weightValue) &&
      (goal !== 'bulk' || weightValue === null || targetValue > weightValue));

  const bodyValidationMessage =
    sex === null ? 'Wybierz płeć.' :
    ageValue === null || !Number.isInteger(ageValue) || ageValue < 13 || ageValue > 100
      ? 'Wpisz wiek w pełnych latach od 13 do 100.' :
    heightValue === null || heightValue < 120 || heightValue > 230
      ? 'Wpisz wzrost od 120 do 230 cm.' :
    weightValue === null || weightValue < 30 || weightValue > 300
      ? 'Wpisz wagę od 30 do 300 kg.' :
      null;

  const valid =
    bodyValidationMessage === null && targetValid &&
    (kcalValue === null || (Number.isInteger(kcalValue) && kcalValue >= 800 && kcalValue <= 7000));

  const profile: DietProfileInput | null = valid
    ? {
        sex: sex!,
        age: ageValue!,
        heightCm: heightValue!,
        weightKg: weightValue!,
        targetWeightKg: targetValue,
        activity,
        goal,
        weeklyPaceKg: activePace,
        kcalTarget: kcalValue,
      }
    : null;
  const bmr = profile ? calculateBmr(profile) : 0;
  const tdee = profile ? calculateTdee(profile) : 0;
  const targets = profile ? calculateTargets(withPace(profile, tdee, bmr)) : null;
  const paceResult = profile && activePace ? kcalForPace(tdee, bmr, goal, activePace) : null;
  const weeks = profile && activePace ? weeksToTarget(goal, profile.weightKg, targetValue, activePace) : null;
  const aggressive = profile && activePace ? isAggressivePace(goal, profile.weightKg, activePace) : false;
  const macroKcal = targets ? { protein: targets.protein * 4, carbs: targets.carbs * 4, fat: targets.fat * 9 } : null;

  const save = async () => {
    if (!userId || !profile || saving) return;
    setSaving(true);
    setError(null);
    setSkipError(null);
    try {
      await saveProfile(userId, profile);
      if (onboarding) await onboarding.onComplete();
      else router.back();
    } catch (reason) {
      setError(errorMessage(reason, 'Nie udało się zapisać.'));
      setSaving(false);
    }
  };

  const targetField = (
    <View style={[styles.target, !targetValid && styles.targetError]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={8.5} stroke="#A3E635" strokeWidth={1.8} />
        <Circle cx={12} cy={12} r={4.5} stroke="#A3E635" strokeWidth={1.8} />
        <Circle cx={12} cy={12} r={1.3} fill="#A3E635" />
      </Svg>
      <View style={styles.targetText}>
        <Text style={styles.targetTitle}>Waga docelowa</Text>
        <Text style={styles.targetHint}>
          {targetValid ? 'opcjonalnie · przy redukcji niższa, przy masie wyższa' : goal === 'cut' ? 'przy redukcji musi być niższa od wagi' : goal === 'bulk' ? 'przy masie musi być wyższa od wagi' : 'wpisz 30–300 kg'}
        </Text>
      </View>
      <View style={styles.targetInputWrap}>
        <TextInput
          value={targetWeight}
          onChangeText={setTargetWeight}
          keyboardType="decimal-pad"
          maxLength={5}
          placeholder="np. 70"
          placeholderTextColor="#5F6962"
          selectionColor="#A3E635"
          selectTextOnFocus
          accessibilityLabel="Waga docelowa w kilogramach"
          style={styles.targetInput}
        />
        <Text style={styles.targetUnit}>kg</Text>
      </View>
    </View>
  );

  async function skipNutrition() {
    if (!onboarding || saving) return;
    setSaving(true);
    setSkipError(null);
    try {
      if (userId && onboarding.initialProfile) {
        await saveProfile(userId, onboarding.initialProfile);
      }
      await onboarding.onComplete();
    } catch (reason) {
      setSkipError(errorMessage(reason, 'Nie udało się pominąć konfiguracji diety.'));
      setSaving(false);
    }
  }

  return (
    <WorkoutScreen>
      <ScrollView key={String(showNutritionGoal)} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {onboarding ? (
          <View className="gap-2">
            <OnboardingHeader
              step={onboarding.step ?? (showNutritionGoal ? 4 : 3)}
              totalSteps={onboarding.totalSteps}
              title={showNutritionGoal ? 'Ustaw cel żywieniowy' : 'Dane do wyliczenia kalorii'}
              description={showNutritionGoal
                ? 'Wybierz cel lub pomiń ten krok. Ustawienia znajdziesz później w zakładce Dieta.'
                : 'Podaj dane, jeśli chcesz ustawić cel kalorii i makroskładników.'}
            />
            <View className="flex-row justify-between">
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => onboarding.startAtGoal || !showNutritionGoal
                  ? onboarding.onBack()
                  : setShowNutritionGoal(false)}
                className="min-h-12 justify-center px-2">
                <Text className="font-bold text-white/70">Wstecz</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={onboarding.startAtGoal ? 'Pomiń konfigurację' : 'Pomiń konfigurację diety'}
                disabled={saving}
                onPress={() => { void skipNutrition(); }}
                className="min-h-12 justify-center rounded-xl border border-mint/30 bg-mint/10 px-4">
                <Text className="font-extrabold text-mint">
                  {saving ? 'Zapisuję…' : onboarding.startAtGoal ? 'Pomiń konfigurację' : 'Pomiń'}
                </Text>
              </Pressable>
            </View>
            {skipError && <Text accessibilityRole="alert" style={dietUi.error}>{skipError}</Text>}
          </View>
        ) : <DietHeader eyebrow="DIETA" title="Twój cel" />}
        {loading && userId ? (
          <ActivityIndicator color="#A3E635" style={styles.loading} />
        ) : (
          <>
            {showingGoal && (
              <>
                <Text style={dietUi.sectionEyebrow}>CEL</Text>
                <View style={styles.goals}>
                  {GOALS.map((item) => {
                    const on = goal === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setGoal(item.key)}
                        style={({ pressed }) => [styles.goalWrap, on && tileGlow, pressed && styles.pressed]}>
                        <LinearGradient
                          colors={on ? ['#121A12', '#060906'] : ['#121412', '#060706']}
                          style={[styles.goal, on && styles.goalOn]}>
                          {on ? (
                            <LinearGradient colors={['#22C55E', '#A3E635']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.goalIcon}>
                              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                                <Path d={item.icon} stroke="#06210D" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                              </Svg>
                            </LinearGradient>
                          ) : (
                            <View style={[styles.goalIcon, styles.goalIconOff]}>
                              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                                <Path d={item.icon} stroke="#8A948C" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
                              </Svg>
                            </View>
                          )}
                          <Text style={styles.goalLabel}>{item.label}</Text>
                          <Text style={[styles.goalHint, on && styles.goalHintOn]}>
                            {on && activePace && item.key !== 'maintain'
                              ? `${dailyKcalDelta(item.key, activePace) > 0 ? '+' : '−'}${Math.abs(dailyKcalDelta(item.key, activePace))} kcal`
                              : item.hint}
                          </Text>
                        </LinearGradient>
                      </Pressable>
                    );
                  })}
                </View>

                {paceOptions && activePace ? (
                  <ObsidianCard highlighted contentStyle={styles.card}>
                    <View style={styles.paceHead}>
                      <View>
                        <Text style={dietUi.sectionEyebrow}>TEMPO</Text>
                        <Text style={styles.paceValue}>
                          {goal === 'cut' ? '−' : '+'}{formatPace(activePace)}
                        </Text>
                      </View>
                      <View style={styles.paceBadge}>
                        <Text style={styles.paceBadgeText}>{PACE_LABELS[activePace] ?? ''}</Text>
                      </View>
                    </View>
                    <PaceSlider options={paceOptions} value={activePace} onChange={setPace} />
                    <Text style={styles.paceInfo}>
                      {paceResult ? `${dailyKcalDelta(goal, activePace) > 0 ? '+' : '−'}${Math.abs(dailyKcalDelta(goal, activePace))} kcal dziennie` : ''}
                      {weeks && targetValue ? ` · do ${formatInput(targetValue)} kg ok. ${weeks} tyg. (${formatTargetDate(weeks)})` : ''}
                    </Text>
                    {kcalValue ? <Text style={styles.paceNote}>Masz własny cel kcal – tempo jest tylko informacją.</Text> : null}
                    {paceResult?.floored ? (
                      <Text style={styles.paceWarn}>Nie schodzimy poniżej BMR ({formatKcal(bmr)} kcal) – realne tempo będzie wolniejsze.</Text>
                    ) : aggressive ? (
                      <Text style={styles.paceWarn}>
                        {goal === 'cut' ? 'Ponad 1 % masy ciała tygodniowo – łatwo stracić mięśnie.' : 'Tak szybka masa to zwykle sporo tłuszczu.'}
                      </Text>
                    ) : null}
                  </ObsidianCard>
                ) : null}
                {onboarding && goal !== 'maintain' && (
                  <ObsidianCard contentStyle={styles.card}>{targetField}</ObsidianCard>
                )}
              </>
            )}

            {showingBody && (
              <>
                <ObsidianCard contentStyle={styles.card}>
                  <View style={styles.segment}>
                    {(['male', 'female'] as const).map((key) => (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: sex === key }}
                        onPress={() => setSex(key)}
                        style={[styles.segmentItem, sex === key && styles.segmentOn]}>
                        <Text style={[styles.segmentText, sex === key && styles.segmentTextOn]}>{key === 'male' ? 'Mężczyzna' : 'Kobieta'}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.steppers}>
                    <Stepper label="WIEK" value={age} onChange={setAge} step={1} min={13} max={100} wholeNumbers />
                    <Stepper label="WZROST" unit="cm" value={height} onChange={setHeight} step={1} min={120} max={230} />
                    <Stepper label="WAGA" unit="kg" value={weight} onChange={setWeight} step={0.5} min={30} max={300} />
                  </View>

                  {!onboarding && targetField}
                </ObsidianCard>

                <Text style={dietUi.sectionEyebrow}>AKTYWNOŚĆ</Text>
                <View style={styles.activities}>
                  {ACTIVITIES.map((item) => {
                    const on = activity === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setActivity(item.key)}
                        style={({ pressed }) => [styles.activity, on && styles.activityOn, pressed && styles.pressed]}>
                        <LevelBars level={item.level} />
                        <View style={styles.activityText}>
                          <View style={styles.activityTitleRow}>
                            <Text style={styles.activityLabel}>{item.label}</Text>
                            {item.key === suggestedActivity ? (
                              <View style={styles.tag}>
                                <Text style={styles.tagText}>TWÓJ PLAN</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={styles.activityHint}>{item.hint}</Text>
                        </View>
                        <Text style={[styles.activityFactor, on && styles.activityFactorOn]}>{item.factor}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {showingGoal && (
              <>
                <View style={[styles.lip, lipShadow]}>
                  <View style={styles.result}>
                    <View pointerEvents="none" style={styles.topLight} />
                    <Text style={[dietUi.sectionEyebrow, styles.center]}>TWÓJ CEL NA DZIEŃ</Text>
                    {profile && targets && macroKcal ? (
                      <>
                        <View style={styles.big}>
                          <Text style={styles.bigValue}>{formatKcal(targets.kcal)}</Text>
                          <Text style={styles.bigUnit}>kcal</Text>
                        </View>
                        <View style={styles.chain}>
                          <View style={styles.chainItem}>
                            <Text style={styles.chainValue}>{formatKcal(bmr)}</Text>
                            <Text style={styles.chainLabel}>BMR</Text>
                          </View>
                          <Text style={styles.chainArrow}>→</Text>
                          <View style={styles.chainItem}>
                            <Text style={styles.chainValue}>{formatKcal(tdee)}</Text>
                            <Text style={styles.chainLabel}>z ruchem</Text>
                          </View>
                          <Text style={styles.chainArrow}>→</Text>
                          <View style={styles.chainItem}>
                            <Text style={styles.chainValue}>
                              {kcalValue ? 'ręcznie' : activePace ? `${dailyKcalDelta(goal, activePace) > 0 ? '+' : '−'}${Math.abs(dailyKcalDelta(goal, activePace))}` : GOAL_DELTA[goal]}
                            </Text>
                            <Text style={styles.chainLabel}>{GOAL_WORD[goal]}</Text>
                          </View>
                        </View>
                        <View style={styles.split}>
                          <View style={{ flex: macroKcal.protein, backgroundColor: '#4ADE80' }} />
                          <View style={{ flex: macroKcal.carbs, backgroundColor: '#A3E635' }} />
                          <View style={{ flex: macroKcal.fat, backgroundColor: '#D9F99D' }} />
                        </View>
                        <View style={styles.legend}>
                          {([
                            ['Białko', targets.protein, '#4ADE80'],
                            ['Węgle', targets.carbs, '#A3E635'],
                            ['Tłuszcze', targets.fat, '#D9F99D'],
                          ] as const).map(([label, grams, color]) => (
                            <View key={label} style={styles.legendItem}>
                              <View style={styles.legendLabelRow}>
                                <View style={[styles.legendDot, { backgroundColor: color }]} />
                                <Text style={styles.legendLabel}>{label}</Text>
                              </View>
                              <Text style={styles.legendValue}>{grams} g</Text>
                            </View>
                          ))}
                        </View>
                      </>
                    ) : (
                      <Text style={[dietUi.muted, styles.center]}>Uzupełnij wiek (13–100), wzrost (120–230 cm) i wagę (30–300 kg).</Text>
                    )}

                    <View style={styles.manual}>
                      <Text style={styles.manualLabel}>Własny cel kcal</Text>
                      {editingKcal ? (
                        <View style={styles.manualInputWrap}>
                          <TextInput
                            autoFocus={!manualKcal}
                            value={manualKcal}
                            onChangeText={setManualKcal}
                            keyboardType="number-pad"
                            maxLength={4}
                            placeholder="wyliczony"
                            placeholderTextColor="#4B544D"
                            selectionColor="#A3E635"
                            accessibilityLabel="Własny cel kcal"
                            style={styles.manualInput}
                          />
                          <Text style={styles.stepperUnit}>kcal</Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Wróć do wyliczonego celu"
                            hitSlop={8}
                            onPress={() => {
                              setManualKcal('');
                              setEditingKcal(false);
                            }}>
                            <Text style={styles.manualClear}>✕</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setEditingKcal(true)}>
                          <Text style={styles.manualLink}>Ustaw ręcznie ›</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              </>
            )}

            {error ? <Text accessibilityRole="alert" style={dietUi.error}>{error}</Text> : null}
            {onboarding && !showNutritionGoal ? (
              <>
                {bodySubmitted && bodyValidationMessage && (
                  <Text accessibilityRole="alert" style={dietUi.error}>{bodyValidationMessage}</Text>
                )}
                <WorkoutButton label="Dalej" disabled={saving} onPress={() => {
                  setBodySubmitted(true);
                  if (bodyValidationMessage === null) {
                    Keyboard.dismiss();
                    setShowNutritionGoal(true);
                  }
                }} />
              </>
            ) : (
              <WorkoutButton
                label={saving ? 'Zapisuję…' : onboarding ? 'Zapisz i rozpocznij' : 'Zapisz cel'}
                onPress={save}
                disabled={!profile || saving || !userId}
              />
            )}
          </>
        )}
      </ScrollView>
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, paddingBottom: 40, paddingHorizontal: 16, paddingTop: 12 },
  loading: { marginTop: 40 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.8 },

  goals: { columnGap: 8, flexDirection: 'row' },
  goalWrap: { borderRadius: 18, flex: 1 },
  goal: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    borderWidth: 1,
    gap: 6,
    paddingBottom: 11,
    paddingHorizontal: 6,
    paddingTop: 12,
  },
  goalOn: { borderColor: '#A3E635' },
  goalIcon: { alignItems: 'center', borderRadius: 13, height: 38, justifyContent: 'center', width: 38 },
  goalIconOff: { backgroundColor: '#0A0D0B', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 },
  goalLabel: { color: '#F5F7F2', fontSize: 13.5, fontWeight: '900' },
  goalHint: { color: '#7F8983', fontSize: 11, fontWeight: '700' },
  goalHintOn: { color: '#D9F99D' },

  card: { gap: 12, padding: 16 },
  paceHead: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' },
  paceValue: { color: '#F5F7F2', fontSize: 24, fontVariant: ['tabular-nums'], fontWeight: '900', marginTop: 2 },
  paceBadge: { backgroundColor: 'rgba(163,230,53,0.12)', borderColor: 'rgba(163,230,53,0.4)', borderRadius: 10, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  paceBadgeText: { color: '#D9F99D', fontSize: 11, fontWeight: '900' },
  paceInfo: { color: '#9AA69F', fontSize: 12.5, fontWeight: '700', lineHeight: 18 },
  paceNote: { color: '#7F8983', fontSize: 11.5 },
  paceWarn: { color: '#FBBF24', fontSize: 11.5, fontWeight: '700', lineHeight: 16 },
  sliderHit: { height: 34, justifyContent: 'center' },
  sliderTrackWrap: { height: THUMB, justifyContent: 'center' },
  sliderTrack: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 4, height: 8, marginHorizontal: THUMB / 2, overflow: 'hidden' },
  sliderFill: { borderRadius: 4, height: 8, left: 0, position: 'absolute', top: 0 },
  sliderStop: { backgroundColor: '#2A322C', borderRadius: 5, height: 10, position: 'absolute', top: THUMB / 2 - 5, width: 10 },
  sliderStopOn: { backgroundColor: '#06210D' },
  sliderThumb: {
    backgroundColor: '#F5F7F2',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: THUMB / 2,
    borderWidth: 4,
    height: THUMB,
    position: 'absolute',
    top: 0,
    width: THUMB,
  },
  sliderTicks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  sliderTick: { alignItems: 'center', minWidth: THUMB },
  sliderTickText: { color: '#5F6962', fontSize: 11, fontWeight: '800' },
  sliderTickTextOn: { color: '#D9F99D' },
  segment: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    padding: 4,
  },
  segmentItem: { alignItems: 'center', borderRadius: 12, flex: 1, height: 36, justifyContent: 'center' },
  segmentOn: { backgroundColor: '#1A2219', borderColor: 'rgba(163,230,53,0.5)', borderWidth: 1 },
  segmentText: { color: '#8A948C', fontSize: 13, fontWeight: '800' },
  segmentTextOn: { color: '#F5F7F2' },

  steppers: { columnGap: 8, flexDirection: 'row' },
  stepper: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.035)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    paddingBottom: 8,
    paddingHorizontal: 6,
    paddingTop: 10,
  },
  stepperLabel: { color: '#8A948C', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  stepperValueRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', minHeight: 34, width: '100%' },
  stepperInput: {
    color: '#F5F7F2',
    flexGrow: 0,
    flexShrink: 0,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
    height: 34,
    minWidth: 42,
    padding: 0,
    textAlign: 'center',
    width: 54,
  },
  stepperUnit: { color: '#7F8983', fontSize: 11, fontWeight: '800', marginLeft: 2 },
  stepperButtons: { columnGap: 6, flexDirection: 'row', marginTop: 2, position: 'relative', zIndex: 2 },
  stepperButton: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 9,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 32,
  },
  stepperButtonText: { color: '#A3E635', fontSize: 16, fontWeight: '900' },

  target: {
    alignItems: 'center',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 16,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    columnGap: 12,
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  targetError: { borderColor: 'rgba(248,113,113,0.6)' },
  targetText: { flex: 1, minWidth: 0 },
  targetTitle: { color: '#F5F7F2', fontSize: 13.5, fontWeight: '800' },
  targetHint: { color: '#7F8983', fontSize: 11.5 },
  targetInputWrap: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    flexShrink: 0,
    height: 46,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    width: 116,
  },
  targetInput: {
    color: '#D9F99D',
    flex: 1,
    fontSize: 18,
    fontWeight: '900',
    minWidth: 0,
    padding: 0,
    textAlign: 'right',
  },
  targetUnit: { color: '#7F8983', fontSize: 12, fontWeight: '800', marginLeft: 6 },

  activities: { gap: 6 },
  activity: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    borderWidth: 1,
    columnGap: 12,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  activityOn: { backgroundColor: 'rgba(163,230,53,0.07)', borderColor: 'rgba(163,230,53,0.7)' },
  bars: { alignItems: 'flex-end', columnGap: 3, flexDirection: 'row', height: 22, width: 34 },
  bar: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 2, width: 5 },
  barOn: { backgroundColor: '#A3E635' },
  activityText: { flex: 1, minWidth: 0 },
  activityTitleRow: { alignItems: 'center', columnGap: 6, flexDirection: 'row' },
  activityLabel: { color: '#F5F7F2', fontSize: 13.5, fontWeight: '800' },
  activityHint: { color: '#7F8983', fontSize: 11.5 },
  activityFactor: { color: '#7F8983', fontSize: 11.5, fontWeight: '800' },
  activityFactorOn: { color: '#D9F99D' },
  tag: { backgroundColor: '#A3E635', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  tagText: { color: '#06210D', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.6 },

  // Box „z wargą” – jak podsumowanie na ekranie Dieta.
  lip: { backgroundColor: '#020302', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 28, borderWidth: 1 },
  result: { backgroundColor: '#0E120F', borderRadius: 27, gap: 14, marginBottom: 6, overflow: 'hidden', padding: 18 },
  topLight: { backgroundColor: 'rgba(255,255,255,0.08)', height: 1, left: 20, position: 'absolute', right: 20, top: 0 },
  big: { alignItems: 'flex-end', columnGap: 6, flexDirection: 'row', justifyContent: 'center' },
  bigValue: { color: '#4ADE80', fontSize: 46, fontVariant: ['tabular-nums'], fontWeight: '900', letterSpacing: -1, lineHeight: 50 },
  bigUnit: { color: '#9AA69F', fontSize: 14, fontWeight: '800', marginBottom: 8 },
  chain: { alignItems: 'center', columnGap: 10, flexDirection: 'row', justifyContent: 'center' },
  chainItem: { alignItems: 'center' },
  chainValue: { color: '#F5F7F2', fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '900' },
  chainLabel: { color: '#7F8983', fontSize: 11, fontWeight: '700' },
  chainArrow: { color: '#A3E635', fontSize: 13, fontWeight: '900' },
  split: { borderRadius: 5, columnGap: 2, flexDirection: 'row', height: 10, overflow: 'hidden' },
  legend: { columnGap: 8, flexDirection: 'row' },
  legendItem: { flex: 1 },
  legendLabelRow: { alignItems: 'center', columnGap: 5, flexDirection: 'row' },
  legendDot: { borderRadius: 2, height: 8, width: 8 },
  legendLabel: { color: '#8A948C', fontSize: 11, fontWeight: '700' },
  legendValue: { color: '#F5F7F2', fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '900' },
  manual: {
    alignItems: 'center',
    borderTopColor: 'rgba(255,255,255,0.06)',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  manualLabel: { color: '#9AA69F', fontSize: 12.5, fontWeight: '700' },
  manualLink: { color: '#A3E635', fontSize: 12.5, fontWeight: '800' },
  manualInputWrap: { alignItems: 'center', columnGap: 8, flexDirection: 'row' },
  manualInput: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 10,
    borderWidth: 1,
    color: '#F5F7F2',
    fontSize: 15,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: 'right',
    width: 96,
  },
  manualClear: { color: '#7F8983', fontSize: 14, fontWeight: '900' },
});

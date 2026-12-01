import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip, DietField, DietHeader, dietUi } from '@/components/diet/diet-ui';
import { formatKcal } from '@/components/diet/diet-summary-card';
import { ObsidianCard } from '@/components/obsidian-card';
import { WorkoutButton, WorkoutScreen } from '@/components/workout-ui';
import { useAuth } from '@/hooks/use-auth';
import { saveProfile } from '@/hooks/use-diet';
import {
  ACTIVITY_LABELS,
  activityFromWeeklyGoal,
  calculateBmr,
  calculateGoalCalorieTarget,
  calculateGoalTimeline,
  calculateTargets,
  calculateTdee,
  GOAL_LABELS,
  parseNumericInput,
  type ActivityLevel,
  type DietGoal,
  type DietProfileInput,
  type Sex,
  type WeightChangeRate,
  WEIGHT_CHANGE_RATE_OPTIONS,
} from '@/lib/nutrition';
import { loadDietProfile } from '@/services/diet-repository';

function formatGoalDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function DietProfileScreen() {
  const router = useRouter();
  const { user, weeklyWorkoutGoal } = useAuth();
  const userId = user?.id ?? null;
  const suggestedActivity = activityFromWeeklyGoal(weeklyWorkoutGoal);

  const [loading, setLoading] = useState(true);
  const [sex, setSex] = useState<Sex>('male');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [weightChangeRate, setWeightChangeRate] = useState<WeightChangeRate>(0.5);
  const [activity, setActivity] = useState<ActivityLevel>(suggestedActivity);
  const [goal, setGoal] = useState<DietGoal>('maintain');
  const [manualKcal, setManualKcal] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    loadDietProfile(userId)
      .then((profile) => {
        if (!profile) return;
        setSex(profile.sex);
        setAge(String(profile.age));
        setHeight(String(profile.heightCm));
        setWeight(String(profile.weightKg));
        setTargetWeight(profile.targetWeightKg == null ? '' : String(profile.targetWeightKg));
        setWeightChangeRate(profile.weightChangeRateKgPerWeek ?? 0.5);
        setActivity(profile.activity);
        setGoal(profile.goal);
        setManualKcal(profile.kcalTarget ? String(profile.kcalTarget) : '');
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Nie udało się wczytać profilu.'))
      .finally(() => setLoading(false));
  }, [userId]);

  const ageValue = parseNumericInput(age);
  const heightValue = parseNumericInput(height);
  const weightValue = parseNumericInput(weight);
  const targetWeightValue = parseNumericInput(targetWeight);
  const kcalValue = parseNumericInput(manualKcal);
  const kcalInputValid = manualKcal.trim() === ''
    || (kcalValue !== null && Number.isInteger(kcalValue) && kcalValue >= 800 && kcalValue <= 7000);
  const targetWeightInputValid = targetWeight.trim() === ''
    || (targetWeightValue !== null && targetWeightValue >= 30 && targetWeightValue <= 300);
  const targetWeightDirectionValid = targetWeightValue === null || weightValue === null
    || (goal === 'cut' ? targetWeightValue < weightValue : goal === 'bulk' ? targetWeightValue > weightValue : true);
  const valid =
    ageValue !== null && Number.isInteger(ageValue) && ageValue >= 13 && ageValue <= 100 &&
    heightValue !== null && heightValue >= 120 && heightValue <= 230 &&
    weightValue !== null && weightValue >= 30 && weightValue <= 300 &&
    targetWeightInputValid && targetWeightDirectionValid &&
    kcalInputValid;
  const goalTimeline = weightValue !== null && targetWeightValue !== null
    ? calculateGoalTimeline({ goal, weightKg: weightValue, targetWeightKg: targetWeightValue }, weightChangeRate)
    : null;

  const profile: DietProfileInput | null = valid
    ? {
      sex,
      age: ageValue!,
      heightCm: heightValue!,
      weightKg: weightValue!,
      targetWeightKg: targetWeightValue,
      weightChangeRateKgPerWeek: goal === 'maintain' ? null : weightChangeRate,
      estimatedGoalWeeks: goalTimeline?.weeks ?? null,
      estimatedGoalDate: goalTimeline?.date ?? null,
      activity,
      goal,
      kcalTarget: kcalValue,
    }
    : null;
  const targets = profile ? calculateTargets(profile) : null;
  const caloriePlan = profile ? calculateGoalCalorieTarget(profile) : null;

  const save = async () => {
    if (!userId || !profile) return;
    setSaving(true);
    setError(null);
    try {
      await saveProfile(userId, profile);
      router.back();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nie udało się zapisać.');
      setSaving(false);
    }
  };

  return (
    <WorkoutScreen>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <DietHeader eyebrow="DIETA" title="Twój cel" />
        {loading && userId ? (
          <ActivityIndicator color="#A3E635" style={styles.loading} />
        ) : (
          <>
            <Text style={dietUi.sectionEyebrow}>CEL</Text>
            <View style={dietUi.chips}>
              {(Object.keys(GOAL_LABELS) as DietGoal[]).map((key) => (
                <Chip key={key} label={GOAL_LABELS[key]} active={goal === key} onPress={() => {
                  setGoal(key);
                  setManualKcal('');
                }} />
              ))}
            </View>
            {goal !== 'maintain' ? (
              <>
                <Text style={dietUi.sectionEyebrow}>TEMPO ZMIANY MASY</Text>
                <View style={dietUi.chips}>
                  {WEIGHT_CHANGE_RATE_OPTIONS.map((option) => (
                    <Chip key={option.value} label={option.label} active={weightChangeRate === option.value} onPress={() => {
                      setWeightChangeRate(option.value);
                      setManualKcal('');
                    }} />
                  ))}
                </View>
              </>
            ) : null}

            <ObsidianCard contentStyle={styles.card}>
              <View style={dietUi.chips}>
                <Chip label="Mężczyzna" active={sex === 'male'} onPress={() => {
                  setSex('male');
                  setManualKcal('');
                }} />
                <Chip label="Kobieta" active={sex === 'female'} onPress={() => {
                  setSex('female');
                  setManualKcal('');
                }} />
              </View>
              <View style={styles.row}>
                <DietField label="WIEK" value={age} onChangeText={(value) => {
                  setAge(value);
                  setManualKcal('');
                }} keyboardType="number-pad" maxLength={3} />
                <DietField label="WZROST" suffix="cm" value={height} onChangeText={(value) => {
                  setHeight(value);
                  setManualKcal('');
                }} keyboardType="decimal-pad" maxLength={5} />
                <DietField label="WAGA" suffix="kg" value={weight} onChangeText={(value) => {
                  setWeight(value);
                  setManualKcal('');
                }} keyboardType="decimal-pad" maxLength={5} />
              </View>
              <DietField
                label="WAGA DOCELOWA (OPCJONALNIE)"
                suffix="kg"
                value={targetWeight}
                onChangeText={setTargetWeight}
                keyboardType="decimal-pad"
                maxLength={5}
              />
              <Text style={targetWeightInputValid && targetWeightDirectionValid ? dietUi.muted : dietUi.error}>
                Wpisz 30–300 kg. Przy redukcji waga docelowa powinna być niższa, a przy masie wyższa od aktualnej.
              </Text>
            </ObsidianCard>

            <Text style={dietUi.sectionEyebrow}>AKTYWNOŚĆ</Text>
            <Text style={dietUi.muted}>
              Podpowiedź z Twojego celu treningów ({weeklyWorkoutGoal}× w tygodniu): {ACTIVITY_LABELS[suggestedActivity].toLowerCase()}.
            </Text>
            <View style={dietUi.chips}>
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((key) => (
                <Chip key={key} label={ACTIVITY_LABELS[key]} active={activity === key} onPress={() => {
                  setActivity(key);
                  setManualKcal('');
                }} />
              ))}
            </View>

            <ObsidianCard highlighted={Boolean(targets)} contentStyle={styles.card}>
              <Text style={dietUi.sectionEyebrow}>TWOJE ZAPOTRZEBOWANIE</Text>
              {profile && targets ? (
                <>
                  <View style={styles.stats}>
                    <View style={styles.stat}>
                      <Text style={styles.statValue}>{formatKcal(calculateBmr(profile))}</Text>
                      <Text style={styles.statLabel}>BMR (spoczynek)</Text>
                    </View>
                    <View style={styles.stat}>
                      <Text style={styles.statValue}>{formatKcal(calculateTdee(profile))}</Text>
                      <Text style={styles.statLabel}>TDEE (z ruchem)</Text>
                    </View>
                    <View style={styles.stat}>
                      <Text style={[styles.statValue, styles.statAccent]}>{formatKcal(targets.kcal)}</Text>
                      <Text style={styles.statLabel}>cel kcal</Text>
                    </View>
                  </View>
                  <Text style={dietUi.muted}>
                    Białko {targets.protein} g · Węgle {targets.carbs} g · Tłuszcze {targets.fat} g
                  </Text>
                  {goal !== 'maintain' ? (
                    <Text style={styles.estimate}>
                      {goalTimeline
                        ? `Szacowany czas: ok. ${goalTimeline.weeks.toLocaleString('pl-PL')} tygodni (do ${formatGoalDate(goalTimeline.date)}).`
                        : 'Dodaj wagę docelową, aby oszacować termin.'}
                    </Text>
                  ) : null}
                  {caloriePlan?.minimumApplied && kcalValue === null ? (
                    <Text style={styles.warning}>
                      Wybrane tempo wymagałoby zejścia poniżej BMR. Ograniczyliśmy deficyt, więc rzeczywiste tempo może być wolniejsze.
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={dietUi.muted}>Uzupełnij wiek (13–100), wzrost (120–230 cm) i wagę (30–300 kg).</Text>
              )}
              <DietField
                label="CEL KCAL (opcjonalnie)"
                suffix="kcal"
                value={manualKcal}
                onChangeText={setManualKcal}
                keyboardType="number-pad"
                placeholder="zostaw puste = wyliczony"
                maxLength={4}
              />
              <Text style={dietUi.muted}>Pozostaw puste, aby obliczyć cel automatycznie.</Text>
            </ObsidianCard>

            {error ? <Text style={dietUi.error}>{error}</Text> : null}
            <WorkoutButton label={saving ? 'Zapisuję…' : 'Zapisz cel'} onPress={save} disabled={!profile || saving || !userId} />
            <Text style={styles.footnote}>
              Wzór Harrisa–Benedicta. Tempo zmiany masy przeliczane jako 7700 kcal/kg; cel redukcyjny nie spada poniżej BMR.
              Białko 2,0 g/kg; tłuszcze 25 % kalorii.
            </Text>
          </>
        )}
      </ScrollView>
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, paddingBottom: 40, paddingHorizontal: 16, paddingTop: 12 },
  loading: { marginTop: 40 },
  card: { gap: 12, padding: 16 },
  row: { columnGap: 8, flexDirection: 'row' },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { color: '#F5F7F2', fontSize: 20, fontVariant: ['tabular-nums'], fontWeight: '900' },
  statAccent: { color: '#4ADE80' },
  statLabel: { color: '#8A948C', fontSize: 10, fontWeight: '800', marginTop: 2 },
  estimate: { color: '#D9F99D', fontSize: 12, fontWeight: '800', lineHeight: 18 },
  warning: { color: '#FCD34D', fontSize: 12, lineHeight: 18 },
  footnote: { color: '#5F6962', fontSize: 11, lineHeight: 16, textAlign: 'center' },
});

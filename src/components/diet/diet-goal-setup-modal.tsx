import { BlurView } from 'expo-blur';
import { useState, type ComponentRef, type RefObject } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, DietField, dietUi } from '@/components/diet/diet-ui';
import { formatKcal } from '@/components/diet/diet-summary-card';
import {
  calculateBmr,
  calculateGoalCalorieTarget,
  calculateGoalTimeline,
  calculateTargets,
  calculateTdee,
  parseNumericInput,
  type DietGoal,
  type DietProfileInput,
  type Sex,
  type WeightChangeRate,
  WEIGHT_CHANGE_RATE_OPTIONS,
} from '@/lib/nutrition';

type Props = {
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  visible: boolean;
  onDismiss: () => void;
  onSave: (profile: DietProfileInput) => Promise<void>;
};

const GOALS: { key: DietGoal; label: string }[] = [
  { key: 'cut', label: 'Redukcja' },
  { key: 'maintain', label: 'Utrzymanie / rekompozycja' },
  { key: 'bulk', label: 'Masa' },
];

function formatGoalDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function DietGoalSetupModal({ blurTarget, visible, onDismiss, onSave }: Props) {
  const insets = useSafeAreaInsets();
  const [sex, setSex] = useState<Sex | null>(null);
  const [goal, setGoal] = useState<DietGoal | null>(null);
  const [weightChangeRate, setWeightChangeRate] = useState<WeightChangeRate>(0.5);
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const ageValue = parseNumericInput(age);
  const heightValue = parseNumericInput(height);
  const weightValue = parseNumericInput(weight);
  const targetWeightValue = parseNumericInput(targetWeight);
  const targetWeightEntered = targetWeight.trim().length > 0;
  const targetWeightValid = !targetWeightEntered
    || (targetWeightValue !== null
      && targetWeightValue >= 30
      && targetWeightValue <= 300
      && (goal !== 'cut' || weightValue === null || targetWeightValue < weightValue)
      && (goal !== 'bulk' || weightValue === null || targetWeightValue > weightValue));
  const goalTimeline = goal && goal !== 'maintain' && weightValue !== null && targetWeightValue !== null
    ? calculateGoalTimeline(
      { goal, weightKg: weightValue, targetWeightKg: targetWeightValue },
      weightChangeRate,
    )
    : null;

  const profile: DietProfileInput | null = sex !== null
    && goal !== null
    && ageValue !== null
    && Number.isInteger(ageValue)
    && ageValue >= 13
    && ageValue <= 100
    && heightValue !== null
    && heightValue >= 120
    && heightValue <= 230
    && weightValue !== null
    && weightValue >= 30
    && weightValue <= 300
    && targetWeightValid
    ? {
      sex,
      goal,
      age: ageValue,
      heightCm: heightValue,
      weightKg: weightValue,
      targetWeightKg: targetWeightValue,
      weightChangeRateKgPerWeek: goal === 'maintain' ? null : weightChangeRate,
      estimatedGoalWeeks: goalTimeline?.weeks ?? null,
      estimatedGoalDate: goalTimeline?.date ?? null,
      activity: 'moderate',
    }
    : null;
  const targets = profile ? calculateTargets(profile) : null;
  const bmr = profile ? calculateBmr(profile) : null;
  const tdee = profile ? calculateTdee(profile) : null;
  const caloriePlan = profile ? calculateGoalCalorieTarget(profile) : null;

  function getValidationError() {
    if (!sex) return 'Wybierz płeć, aby obliczyć zapotrzebowanie.';
    if (!goal) return 'Wybierz swój cel.';
    if (ageValue === null || !Number.isInteger(ageValue) || ageValue < 13 || ageValue > 100) {
      return 'Wiek musi mieścić się w zakresie 13–100 lat.';
    }
    if (heightValue === null || heightValue < 120 || heightValue > 230) {
      return 'Wzrost musi mieścić się w zakresie 120–230 cm.';
    }
    if (weightValue === null || weightValue < 30 || weightValue > 300) {
      return 'Waga musi mieścić się w zakresie 30–300 kg.';
    }
    if (targetWeightEntered && (targetWeightValue === null || targetWeightValue < 30 || targetWeightValue > 300)) {
      return 'Waga docelowa musi mieścić się w zakresie 30–300 kg.';
    }
    if (targetWeightValue !== null && goal === 'cut' && targetWeightValue >= weightValue!) {
      return 'Przy redukcji waga docelowa powinna być niższa od aktualnej.';
    }
    if (targetWeightValue !== null && goal === 'bulk' && targetWeightValue <= weightValue!) {
      return 'Przy zwiększaniu masy waga docelowa powinna być wyższa od aktualnej.';
    }
    if (!profile || !targets) return 'Sprawdź podane dane i spróbuj ponownie.';
    if (
      targets.kcal < 800
      || targets.kcal > 7000
      || targets.protein > 500
      || targets.carbs > 1000
      || targets.fat > 400
    ) {
      return 'Wyliczony cel wykracza poza bezpieczny zakres zapisu. Sprawdź dane i skonsultuj cel ze specjalistą.';
    }
    return null;
  }

  async function handleSave() {
    if (isSaving) return;
    const validationError = getValidationError();
    if (validationError || !profile || !targets) {
      setError(validationError ?? 'Uzupełnij wymagane pola.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave({
        ...profile,
        kcalTarget: targets.kcal,
        proteinTarget: targets.protein,
        carbsTarget: targets.carbs,
        fatTarget: targets.fat,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nie udało się zapisać celu. Spróbuj ponownie.');
    } finally {
      setIsSaving(false);
    }
  }

  function dismiss() {
    if (!isSaving) {
      setError(null);
      onDismiss();
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismiss}>
      <View
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zamknij konfigurację celu na później"
          disabled={isSaving}
          onPress={dismiss}
          style={StyleSheet.absoluteFill}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
          style={styles.keyboardAvoiding}>
          <View accessibilityViewIsModal style={styles.card}>
            <BlurView
              blurTarget={blurTarget}
              blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
              intensity={38}
              tint="dark"
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.blur]}
            />
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <View style={styles.header}>
                <View style={styles.headerCopy}>
                  <Text style={styles.eyebrow}>DIETA · TWÓJ PLAN</Text>
                  <Text style={styles.title}>Ustal swój cel</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Później"
                  disabled={isSaving}
                  onPress={dismiss}
                  style={({ pressed }) => [styles.laterButton, pressed && styles.pressed]}>
                  <Text style={styles.laterText}>Później</Text>
                </Pressable>
              </View>
              <Text style={dietUi.muted}>
                Podaj kilka danych, a obliczymy dzienne kalorie i makroskładniki. Cel możesz zmienić później.
              </Text>

              <View style={styles.section}>
                <Text style={styles.label}>PŁEĆ</Text>
                <View style={dietUi.chips}>
                  <Chip label="Kobieta" active={sex === 'female'} onPress={() => {
                    setSex('female');
                    setError(null);
                  }} />
                  <Chip label="Mężczyzna" active={sex === 'male'} onPress={() => {
                    setSex('male');
                    setError(null);
                  }} />
                </View>
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>DANE CIAŁA</Text>
                <View style={styles.fieldsRow}>
                  <DietField
                    label="WAGA"
                    suffix="kg"
                    value={weight}
                    onChangeText={(value) => {
                      setWeight(value);
                      setError(null);
                    }}
                    keyboardType="decimal-pad"
                    maxLength={5}
                  />
                  <DietField
                    label="WZROST"
                    suffix="cm"
                    value={height}
                    onChangeText={(value) => {
                      setHeight(value);
                      setError(null);
                    }}
                    keyboardType="decimal-pad"
                    maxLength={5}
                  />
                  <DietField
                    label="WIEK"
                    suffix="lat"
                    value={age}
                    onChangeText={(value) => {
                      setAge(value);
                      setError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <Text style={styles.label}>CEL</Text>
                <View style={dietUi.chips}>
                  {GOALS.map((option) => (
                    <Chip
                      key={option.key}
                      label={option.label}
                      active={goal === option.key}
                      onPress={() => {
                        setGoal(option.key);
                        setError(null);
                      }}
                    />
                  ))}
                </View>
                {goal && goal !== 'maintain' ? (
                  <View style={styles.section}>
                    <Text style={styles.label}>TEMPO ZMIANY MASY</Text>
                    <View style={dietUi.chips}>
                      {WEIGHT_CHANGE_RATE_OPTIONS.map((option) => (
                        <Chip
                          key={option.value}
                          label={option.label}
                          active={weightChangeRate === option.value}
                          onPress={() => {
                            setWeightChangeRate(option.value);
                            setError(null);
                          }}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
                <DietField
                  label="WAGA DOCELOWA (OPCJONALNIE)"
                  suffix="kg"
                  value={targetWeight}
                  onChangeText={(value) => {
                    setTargetWeight(value);
                    setError(null);
                  }}
                  keyboardType="decimal-pad"
                  maxLength={5}
                  placeholder="np. 70"
                />
              </View>

              {targets && bmr !== null && tdee !== null ? (
                <View style={styles.preview}>
                  <Text style={styles.previewEyebrow}>SZACOWANE CELE NA DZIEŃ</Text>
                  <Text style={styles.calories}>{formatKcal(targets.kcal)}</Text>
                  <Text style={styles.calorieLabel}>kcal · BMR {formatKcal(bmr)} · TDEE {formatKcal(tdee)}</Text>
                  <View style={styles.macros}>
                    <Text style={styles.macro}>Białko {targets.protein} g</Text>
                    <Text style={styles.macro}>Węgle {targets.carbs} g</Text>
                    <Text style={styles.macro}>Tłuszcze {targets.fat} g</Text>
                  </View>
                  {goal && goal !== 'maintain' ? (
                    <Text style={styles.estimate}>
                      {goalTimeline
                        ? `Szacowany czas: ok. ${goalTimeline.weeks.toLocaleString('pl-PL')} tygodni (do ${formatGoalDate(goalTimeline.date)}).`
                        : 'Podaj prawidłową wagę docelową, aby oszacować termin.'}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {caloriePlan?.minimumApplied ? (
                <Text style={styles.warning}>
                  Wybrane tempo wymagałoby zejścia poniżej BMR. Ograniczyliśmy deficyt, aby cel nie spadł poniżej BMR
                  (ani minimalnego zakresu zapisu 800 kcal); rzeczywiste tempo może być wolniejsze.
                </Text>
              ) : null}
              <Text style={styles.disclaimer}>
                Szacunek: Harris–Benedict, umiarkowana aktywność (1,55), 7700 kcal/kg, białko 2 g/kg i tłuszcze 25% kalorii.
                To nie jest porada medyczna.
              </Text>
              {error ? <Text accessibilityRole="alert" style={dietUi.error}>{error}</Text> : null}
              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={() => void handleSave()}
                style={({ pressed }) => [
                  styles.saveButton,
                  isSaving && styles.saveButtonDisabled,
                  pressed && !isSaving && styles.pressed,
                ]}>
                <Text style={styles.saveButtonText}>{isSaving ? 'Zapisuję cel…' : 'Zapisz i oblicz cel'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(0,0,0,0.72)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  keyboardAvoiding: { flex: 1, justifyContent: 'center' },
  card: {
    alignSelf: 'center',
    backgroundColor: 'rgba(11,16,12,0.72)',
    borderColor: 'rgba(163,230,53,0.24)',
    borderRadius: 26,
    borderWidth: 1,
    elevation: 18,
    maxHeight: '100%',
    maxWidth: 540,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    width: '100%',
  },
  blur: { borderRadius: 26, overflow: 'hidden' },
  content: { gap: 16, padding: 18, paddingBottom: 22 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  headerCopy: { flex: 1, gap: 3 },
  eyebrow: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: '#F5F7F2', fontSize: 23, fontWeight: '900' },
  laterButton: {
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  laterText: { color: '#BEC8C0', fontSize: 12, fontWeight: '800' },
  section: { gap: 9 },
  label: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  fieldsRow: { flexDirection: 'row', gap: 8 },
  preview: {
    backgroundColor: 'rgba(163,230,53,0.075)',
    borderColor: 'rgba(163,230,53,0.2)',
    borderRadius: 18,
    borderWidth: 1,
    gap: 7,
    padding: 14,
  },
  previewEyebrow: { color: '#C4D5C6', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  calories: { color: '#D9F99D', fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '900' },
  calorieLabel: { color: '#8F9B91', fontSize: 11 },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  macro: { color: '#E3EAE4', fontSize: 11, fontWeight: '700' },
  estimate: { color: '#D9F99D', fontSize: 12, fontWeight: '800', lineHeight: 18 },
  warning: { color: '#FCD34D', fontSize: 12, lineHeight: 18 },
  disclaimer: { color: '#778279', fontSize: 10, lineHeight: 15 },
  saveButton: {
    alignItems: 'center',
    backgroundColor: '#A3E635',
    borderRadius: 16,
    minHeight: 50,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#11170D', fontSize: 14, fontWeight: '900' },
  pressed: { opacity: 0.75 },
});

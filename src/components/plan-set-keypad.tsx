/**
 * Klawiatura serii w planie – ta sama zasada co w trakcie treningu: duża liczba, −/+ (kg co 2,5, powt. co 1),
 * „Dalej ›” przeskakuje ciężar → powtórzenia → następna seria. Wartość zapisuje się na bieżąco (onChange).
 * Ciężar trzymamy z kropką („22.5”, jak workout-session), na ekranie z przecinkiem.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type KeypadField = 'weight' | 'reps';

export type KeypadTarget = {
  /** Unikalny klucz pola – zmiana klucza = nowe pole (pierwsza cyfra zastępuje wartość). */
  key: string;
  exerciseName: string;
  setIndex: number;
  field: KeypadField;
  /** Podpis pola, np. „CIĘŻAR (KG)”, „DOCIĄŻENIE (KG)”, „CZAS (SEKUNDY)”. */
  label: string;
  unit: string;
};

type NumberKeypadTarget = {
  key: string;
  label: string;
  unit: string;
  step: number;
  decimalPlaces: number;
};

const LIME = '#A3E635';
const GREEN = '#22C55E';
const KEY_ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [',', '0', '⌫']] as const;
type Key = (typeof KEY_ROWS)[number][number];

export function toDisplay(value: string) {
  return value.replace('.', ',');
}

export function PlanSetKeypad({
  target,
  value,
  onChange,
  onNext,
  onDone,
  error,
}: {
  target: KeypadTarget | NumberKeypadTarget | null;
  value: string;
  onChange: (value: string) => void;
  onNext?: () => void;
  onDone: () => void;
  error?: string | null;
}) {
  const editedField = useRef<string | null>(null);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyHeight = height < 680 ? 37 : 48;
  if (!target) return null;
  const current = target;
  const isSet = 'field' in current;
  const amount = isSet ? (current.field === 'weight' ? 2.5 : 1) : current.step;
  const decimalPlaces = isSet ? (current.field === 'weight' ? 5 : 0) : current.decimalPlaces;

  const press = (key: Key) => {
    const base = editedField.current === current.key || key === '⌫' ? value : '';
    if (key === '⌫') {
      editedField.current = current.key;
      onChange(base.slice(0, -1));
      return;
    }
    if (key === ',') {
      if (!decimalPlaces || base.includes('.')) return;
      editedField.current = current.key;
      onChange(`${base || '0'}.`);
      return;
    }
    const next = `${base}${key}`.replace(/^0(?=\d)/, '');
    if (next.replace('.', '').length > 5) return;
    if ((next.split('.')[1]?.length ?? 0) > decimalPlaces) return;
    editedField.current = current.key;
    onChange(next);
  };

  const step = (direction: 1 | -1) => {
    const number = Math.max(0, (Number.parseFloat(value) || 0) + direction * amount);
    editedField.current = current.key;
    onChange(String(Math.round(number * 100) / 100));
  };

  return (
    <View>
        <LinearGradient colors={['rgba(163,230,53,0.5)', 'rgba(255,255,255,0.04)']} locations={[0, 0.3]} style={styles.edge}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{isSet ? `SERIA ${current.setIndex + 1} · ${current.label}` : current.label}</Text>
              {isSet ? <Text style={styles.exercise} numberOfLines={1}>{current.exerciseName}</Text> : null}
            </View>
            <View style={styles.displayRow}>
              <StepButton label={`−${toDisplay(String(amount))}`} onPress={() => step(-1)} />
              <View style={styles.display} accessibilityLiveRegion="polite">
                <Text style={styles.displayValue}>{toDisplay(value) || '0'}</Text>
                <Text style={styles.displayUnit}>{current.unit}</Text>
              </View>
              <StepButton label={`+${toDisplay(String(amount))}`} onPress={() => step(1)} />
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <View style={styles.grid}>
              <View style={styles.digits}>
                {KEY_ROWS.map((row) => (
                  <View key={row[0]} style={styles.digitRow}>
                  {row.map((key) => {
                  const disabled = key === ',' && !decimalPlaces;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={key === '⌫' ? 'Usuń cyfrę' : key}
                      disabled={disabled}
                      onPress={() => press(key)}
                      style={({ pressed }) => [styles.key, { height: keyHeight }, (key === ',' || key === '⌫') && styles.keySide, pressed && styles.keyPressed, disabled && styles.keyDisabled]}>
                      <Text style={[styles.keyText, (key === ',' || key === '⌫') && styles.keySideText]}>{key}</Text>
                    </Pressable>
                  );
                  })}
                  </View>
                ))}
              </View>
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" onPress={onDone} style={({ pressed }) => [styles.done, pressed && styles.keyPressed]}>
                  <Text style={styles.doneText}>Gotowe</Text>
                </Pressable>
                {onNext ? <Pressable accessibilityRole="button" accessibilityLabel="Następne pole" onPress={onNext} style={({ pressed }) => [styles.nextWrap, pressed && styles.nextPressed]}>
                  <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.next}>
                    <Text style={styles.nextText}>Dalej ›</Text>
                  </LinearGradient>
                </Pressable> : null}
              </View>
            </View>
          </View>
        </LinearGradient>
    </View>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.step, pressed && styles.keyPressed]}>
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  edge: { borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 1, paddingTop: 1 },
  sheet: { backgroundColor: '#0A0D0B', borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingHorizontal: 14, paddingTop: 12 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  title: { color: LIME, fontSize: 10, fontWeight: '900', letterSpacing: 1.3 },
  error: { color: '#FCA5A5', fontSize: 13, marginBottom: 8 },
  exercise: { color: '#9AA59E', flex: 1, fontSize: 12, textAlign: 'right' },
  displayRow: { alignItems: 'center', flexDirection: 'row', gap: 8, marginBottom: 10, marginTop: 8 },
  display: { alignItems: 'baseline', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: LIME, borderRadius: 15, borderWidth: 1.5, flex: 1, flexDirection: 'row', gap: 5, height: 52, justifyContent: 'center', paddingTop: 8 },
  displayValue: { color: '#F4F7F5', fontSize: 28, fontVariant: ['tabular-nums'], fontWeight: '900' },
  displayUnit: { color: '#9AA59E', fontSize: 13, fontWeight: '700' },
  step: { alignItems: 'center', backgroundColor: 'rgba(163,230,53,0.1)', borderColor: 'rgba(163,230,53,0.3)', borderRadius: 15, borderWidth: 1, height: 52, justifyContent: 'center', width: 58 },
  stepText: { color: LIME, fontSize: 13, fontWeight: '900' },
  grid: { flexDirection: 'row', gap: 7 },
  digits: { flex: 1, gap: 7 },
  digitRow: { flexDirection: 'row', gap: 7 },
  key: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 13, flex: 1, justifyContent: 'center' },
  keySide: { backgroundColor: 'rgba(255,255,255,0.03)' },
  keyPressed: { backgroundColor: 'rgba(163,230,53,0.2)' },
  keyDisabled: { opacity: 0.3 },
  keyText: { color: '#F4F7F5', fontSize: 20, fontWeight: '800' },
  keySideText: { color: '#CFD7D1', fontSize: 16 },
  actions: { gap: 7, width: 96 },
  done: { alignItems: 'center', backgroundColor: 'rgba(163,230,53,0.12)', borderRadius: 13, flex: 1, justifyContent: 'center' },
  doneText: { color: LIME, fontSize: 14, fontWeight: '900' },
  nextWrap: { borderRadius: 13, flex: 1, overflow: 'hidden' },
  nextPressed: { opacity: 0.85 },
  next: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  nextText: { color: '#061006', fontSize: 15, fontWeight: '900' },
});

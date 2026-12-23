import { AmbientBackground } from '@/components/ambient-background';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlanSetKeypad } from '@/components/plan-set-keypad';
import { useIntervalTimerAudio } from '@/components/interval-timer-audio-provider';
import {
  getIntervalTimerRouteParams,
  parseIntervalTimerConfig,
  TIMER_DISCIPLINES,
} from '@/lib/interval-timer';

type TimerField = {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
};

function TimeInput({
  label,
  minutes,
  seconds,
  onMinutesChange,
  onSecondsChange,
  onEdit,
}: {
  label: string;
  minutes: string;
  seconds: string;
  onMinutesChange: (value: string) => void;
  onSecondsChange: (value: string) => void;
  onEdit: (field: TimerField) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.timeInputRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, minuty: ${minutes}`}
          onPress={() => onEdit({ label: `${label} · MIN`, unit: 'MIN', value: minutes, onChange: onMinutesChange })}
          style={styles.timePart}>
          <Text style={styles.timeInput}>{minutes}</Text>
          <Text style={styles.timeUnit}>MIN</Text>
        </Pressable>
        <Text style={styles.timeSeparator}>:</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, sekundy: ${seconds}`}
          onPress={() => onEdit({ label: `${label} · SEK`, unit: 'SEK', value: seconds, onChange: onSecondsChange })}
          style={styles.timePart}>
          <Text style={styles.timeInput}>{seconds}</Text>
          <Text style={styles.timeUnit}>SEK</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function IntervalTimerSetupScreen() {
  const router = useRouter();
  const { audioError, playBeep } = useIntervalTimerAudio();
  const [field, setField] = useState<TimerField | null>(null);
  const closeKeypad = () => setField(null);
  const [discipline, setDiscipline] = useState<(typeof TIMER_DISCIPLINES)[number]>('Boks');
  const [rounds, setRounds] = useState('5');
  const [roundMinutes, setRoundMinutes] = useState('03');
  const [roundSeconds, setRoundSeconds] = useState('00');
  const [breakMinutes, setBreakMinutes] = useState('01');
  const [breakSeconds, setBreakSeconds] = useState('00');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const config = useMemo(
    () => parseIntervalTimerConfig({
      discipline,
      rounds,
      roundMinutes,
      roundSeconds,
      breakMinutes,
      breakSeconds,
    }),
    [discipline, rounds, roundMinutes, roundSeconds, breakMinutes, breakSeconds],
  );

  const startTimer = () => {
    if (!config) {
      setValidationMessage('Ustaw od 1 do 30 rund, czas rundy 00:10–60:00 i przerwę 00:00–10:00.');
      return;
    }

    setValidationMessage(null);
    playBeep();
    router.push({
      pathname: '/timer/countdown',
      params: {
        ...getIntervalTimerRouteParams(config),
        startedAt: String(Date.now()),
      },
    });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <AmbientBackground />
      <Stack.Screen options={{ orientation: 'portrait' }} />
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Wróć"
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Text style={styles.backArrow}>‹</Text>
            <Text style={styles.backText}>Wróć</Text>
          </Pressable>

          <View style={styles.heading}>
            <Text style={styles.eyebrow}>SZYBKI START · INTERWAŁY</Text>
            <Text style={styles.title}>Timer sportowy</Text>
            <Text style={styles.subtitle}>
              Ustaw rundy i skup się na treningu — odliczanie poprowadzi Cię przez całą sesję.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionLabel}>DYSCYPLINA</Text>
            <View style={styles.disciplineRow}>
              {TIMER_DISCIPLINES.map((item) => {
                const selected = discipline === item;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    key={item}
                    onPress={() => setDiscipline(item)}
                    style={({ pressed }) => [
                      styles.disciplineOption,
                      selected && styles.disciplineOptionSelected,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={[styles.disciplineText, selected && styles.disciplineTextSelected]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.fields}>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>ILOŚĆ RUND</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Liczba rund: ${rounds}`}
                  onPress={() => setField({ label: 'LICZBA RUND', unit: 'RUND', value: rounds, onChange: setRounds })}
                  style={styles.roundsInputWrap}>
                  <Text style={styles.roundsInput}>{rounds}</Text>
                  <Text style={styles.roundsUnit}>RUND</Text>
                </Pressable>
              </View>

              <TimeInput
                onEdit={setField}
                label="CZAS RUNDY"
                minutes={roundMinutes}
                seconds={roundSeconds}
                onMinutesChange={setRoundMinutes}
                onSecondsChange={setRoundSeconds}
              />

              <TimeInput
                onEdit={setField}
                label="PRZERWA MIĘDZY RUNDAMI"
                minutes={breakMinutes}
                seconds={breakSeconds}
                onMinutesChange={setBreakMinutes}
                onSecondsChange={setBreakSeconds}
              />
            </View>

            {validationMessage ? (
              <Text accessibilityRole="alert" style={styles.validationMessage}>
                {validationMessage}
              </Text>
            ) : null}
            {audioError ? <Text accessibilityRole="alert" style={styles.audioMessage}>{audioError}</Text> : null}
            {Platform.OS === 'web' && (
              <Pressable accessibilityRole="button" onPress={playBeep} style={styles.soundTest}>
                <Text style={styles.soundTestLabel}>Sprawdź dźwięk</Text>
              </Pressable>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rozpocznij timer"
            onPress={startTimer}
            style={({ pressed }) => [styles.startButton, pressed && styles.startButtonPressed]}>
            <LinearGradient
              colors={['#B6F34D', '#72CB36']}
              end={{ x: 1, y: 1 }}
              start={{ x: 0, y: 0 }}
              style={styles.startGradient}>
              <Text style={styles.startLabel}>START</Text>
              <Text style={styles.startHint}>ODLICZANIE 10 SEKUND</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
      <Modal transparent animationType="fade" visible={field !== null} onRequestClose={closeKeypad}>
        <View style={styles.keypadOverlay}>
          <Pressable accessibilityLabel="Zamknij klawiaturę" style={StyleSheet.absoluteFill} onPress={closeKeypad} />
          {field && (
            <PlanSetKeypad
              target={{ key: field.label, label: field.label, unit: field.unit, step: 1, decimalPlaces: 0 }}
              value={field.value}
              onChange={(value) => {
                if (value.length > 2) return;
                const next = value || '0';
                field.onChange(next);
                setField({ ...field, value: next });
              }}
              onDone={closeKeypad}
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  keypadOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  safeArea: {
    backgroundColor: '#050706',
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  content: {
    alignSelf: 'center',
    gap: 20,
    maxWidth: 560,
    width: '100%',
  },
  backButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    minHeight: 40,
    paddingRight: 10,
  },
  backArrow: {
    color: '#A3E635',
    fontSize: 28,
    lineHeight: 30,
  },
  backText: {
    color: '#C6CEC5',
    fontSize: 13,
    fontWeight: '700',
  },
  heading: {
    gap: 8,
  },
  eyebrow: {
    color: '#A3E635',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  title: {
    color: '#F3F6F0',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: '#9AA39A',
    fontSize: 13,
    lineHeight: 20,
    maxWidth: 460,
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.035)',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 24,
    borderWidth: 1,
    gap: 18,
    padding: 18,
  },
  sectionLabel: {
    color: '#A4AEA4',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  disciplineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  disciplineOption: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 14,
    borderWidth: 1,
    flexGrow: 1,
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  disciplineOptionSelected: {
    backgroundColor: 'rgba(163,230,53,0.11)',
    borderColor: 'rgba(163,230,53,0.55)',
  },
  disciplineText: {
    color: '#AAB3AA',
    fontSize: 13,
    fontWeight: '800',
  },
  disciplineTextSelected: {
    color: '#C6F57A',
  },
  fields: {
    gap: 16,
  },
  field: {
    gap: 9,
  },
  fieldLabel: {
    color: '#8E998E',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  roundsInputWrap: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.24)',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    height: 54,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  roundsInput: {
    color: '#F3F6F0',
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    paddingVertical: 8,
    textAlign: 'left',
  },
  roundsUnit: {
    color: '#778277',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  timeInputRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  timePart: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.24)',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    height: 54,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  timeInput: {
    color: '#F3F6F0',
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    paddingVertical: 8,
    textAlign: 'left',
  },
  timeUnit: {
    color: '#778277',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  timeSeparator: {
    color: '#A3E635',
    fontSize: 22,
    fontWeight: '800',
  },
  validationMessage: {
    color: '#FF8E7B',
    fontSize: 12,
    lineHeight: 18,
  },
  audioMessage: {
    color: '#D5B66A',
    fontSize: 11,
    lineHeight: 17,
  },
  soundTest: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#1C2A19',
  },
  soundTestLabel: { color: '#B6F34D', fontSize: 13, fontWeight: '800' },
  startButton: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  startButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  startGradient: {
    alignItems: 'center',
    borderRadius: 18,
    gap: 5,
    justifyContent: 'center',
    minHeight: 74,
  },
  startLabel: {
    color: '#10170A',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 2,
  },
  startHint: {
    color: 'rgba(16,23,10,0.72)',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  pressed: {
    opacity: 0.78,
  },
});

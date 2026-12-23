import { AmbientBackground } from '@/components/ambient-background';
import { StatusBar } from 'expo-status-bar';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useIntervalTimerAudio } from '@/components/interval-timer-audio-provider';
import { useTimerKeepAwake } from '@/hooks/use-timer-keep-awake';
import { useGymApp } from '@/hooks/use-gym-app';
import {
  adjustIntervalTimerOffset,
  formatIntervalTimerClock,
  getIntervalTimerSnapshot,
  parseIntervalTimerConfig,
  type IntervalTimerSnapshot,
} from '@/lib/interval-timer';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function isRoundWarning(snapshot: IntervalTimerSnapshot) {
  return snapshot.phase === 'round' && snapshot.remainingSeconds >= 1 && snapshot.remainingSeconds <= 10;
}

export default function IntervalTimerSessionScreen() {
  useTimerKeepAwake();
  const router = useRouter();
  const { recordSession } = useGymApp();
  const { audioError, playBeep, playFinish, stopSound } = useIntervalTimerAudio();
  const params = useLocalSearchParams<{
    discipline?: string | string[];
    rounds?: string | string[];
    roundMinutes?: string | string[];
    roundSeconds?: string | string[];
    breakMinutes?: string | string[];
    breakSeconds?: string | string[];
    startedAt?: string | string[];
  }>();
  const config = useMemo(
    () => parseIntervalTimerConfig({
      discipline: params.discipline,
      rounds: params.rounds,
      roundMinutes: params.roundMinutes,
      roundSeconds: params.roundSeconds,
      breakMinutes: params.breakMinutes,
      breakSeconds: params.breakSeconds,
    }),
    [
      params.discipline,
      params.rounds,
      params.roundMinutes,
      params.roundSeconds,
      params.breakMinutes,
      params.breakSeconds,
    ],
  );
  const startedAt = typeof params.startedAt === 'string' ? Number(params.startedAt) : Number.NaN;
  const validStartTime = Number.isSafeInteger(startedAt) && startedAt > 0;
  const [snapshot, setSnapshot] = useState<IntervalTimerSnapshot | null>(() =>
    config && validStartTime
      ? getIntervalTimerSnapshot(config, startedAt, Date.now())
      : null);
  const clock = useRef({ offset: 0, pausedAt: null as number | null, phaseStart: startedAt });
  const [paused, setPaused] = useState(false);
  const snapshotRef = useRef<IntervalTimerSnapshot | null>(null);
  const exiting = useRef(false);
  const saveStartedRef = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const { width, height } = useWindowDimensions();
  const [clockHeight, setClockHeight] = useState(0);

  const saveCompletedSession = useCallback(async () => {
    if (!config || saveStartedRef.current) return;
    saveStartedRef.current = true;
    setSaveState('saving');
    setSaveError(null);

    const totalSeconds =
      config.rounds * config.roundSeconds + (config.rounds - 1) * config.breakSeconds;
    const exercises = Array.from(
      { length: config.rounds },
      (_, index) => `Runda ${index + 1}`,
    );
    const plan = {
      id: `timer-${config.discipline.toLowerCase()}`,
      name: `${config.discipline} · ${config.rounds} rund`,
      focus: `Sporty walki · ${config.discipline}`,
      duration: Math.max(1, Math.ceil(totalSeconds / 60)),
      exercises,
      source: 'created' as const,
    };

    try {
      await recordSession(
        plan,
        config.rounds,
        plan.duration,
        undefined,
        `Rundy: ${config.rounds} · praca: ${formatIntervalTimerClock(config.roundSeconds)} · przerwa: ${formatIntervalTimerClock(config.breakSeconds)}`,
      );
      setSaveState('saved');
    } catch (error) {
      console.error('Nie udało się zapisać sesji timera.', error);
      setSaveError(error instanceof Error ? error.message : 'Nieznany błąd zapisu sesji.');
      setSaveState('error');
      saveStartedRef.current = false;
    }
  }, [config, recordSession]);

  const updateTimer = useCallback(() => {
    if (!config || !validStartTime || exiting.current) return;
    const timer = clock.current;
    const virtualNow = (timer.pausedAt ?? Date.now()) + timer.offset;
    // Extra time extends the current phase even beyond its configured duration.
    const phaseTime = Math.max(timer.phaseStart, virtualNow);
    const previous = snapshotRef.current;
    const next = getIntervalTimerSnapshot(config, startedAt, phaseTime);
    if (next.phase !== 'complete') {
      const cycle = config.roundSeconds + config.breakSeconds;
      timer.phaseStart = startedAt + 1000 * ((next.round - 1) * cycle
        + (next.phase === 'rest' ? config.roundSeconds : 0));
      next.remainingSeconds += Math.ceil((phaseTime - virtualNow) / 1000);
    }
    const changed = !previous ||
      previous.phase !== next.phase ||
      previous.round !== next.round ||
      previous.remainingSeconds !== next.remainingSeconds;

    if (changed) {
      snapshotRef.current = next;
      setSnapshot(next);
    }

    if (!changed) return;
    if (next.phase === 'complete') {
      playFinish();
      void saveCompletedSession();
      return;
    }

    const phaseChanged = previous && (previous.phase !== next.phase || previous.round !== next.round);
    if (isRoundWarning(next) || phaseChanged) playBeep();
  }, [config, playBeep, playFinish, saveCompletedSession, startedAt, validStartTime]);

  const complete = snapshot?.phase === 'complete';
  useEffect(() => {
    if (!config || !validStartTime || paused) return;
    updateTimer();
    if (complete) return;
    const timerInterval = setInterval(updateTimer, 100);
    return () => clearInterval(timerInterval);
  }, [complete, config, paused, updateTimer, validStartTime]);

  const togglePause = () => {
    const timer = clock.current;
    const now = Date.now();
    if (timer.pausedAt === null) {
      timer.pausedAt = now;
    } else {
      timer.offset -= now - timer.pausedAt;
      timer.pausedAt = null;
    }
    setPaused(timer.pausedAt !== null);
    updateTimer();
  };

  const adjustTime = (seconds: number) => {
    const current = snapshotRef.current;
    if (!config || !current || current.phase === 'complete') return;
    const timer = clock.current;
    const virtualNow = (timer.pausedAt ?? Date.now()) + timer.offset;
    const duration = current.phase === 'round' ? config.roundSeconds : config.breakSeconds;
    timer.offset = adjustIntervalTimerOffset(timer.offset, virtualNow, timer.phaseStart + duration * 1000, seconds);
    updateTimer();
  };

  const exitTimer = () => {
    exiting.current = true;
    stopSound();
    if (router.canGoBack()) router.back();
    else router.replace('/timer/setup');
  };

  if (!config || !validStartTime || !snapshot) return <Redirect href="/timer/setup" />;

  const isWarning = isRoundWarning(snapshot);
  const clockSize = Math.max(18, Math.min(250, Math.floor(width * 0.39), Math.floor((clockHeight - 42) * 0.78)));
  const phaseLabel = snapshot.phase === 'complete'
    ? 'KONIEC TRENINGU'
    : snapshot.phase === 'rest'
      ? 'PRZERWA'
      : 'RUNDA';

  return (
    <SafeAreaView
      edges={['top', 'right', 'bottom', 'left']}
      style={[styles.screen, isWarning && styles.warningScreen]}>
      <AmbientBackground />
      {isWarning && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.warningScreen]} />}
      <Stack.Screen
        options={{
          orientation: 'landscape',
          gestureEnabled: false,
        }}
      />
      <StatusBar hidden />
      <View style={styles.topbar}>
        <Text style={styles.discipline}>{config.discipline.toUpperCase()}</Text>
        <View style={styles.topbarActions}>
          <Text style={styles.sessionSummary}>
            {config.rounds} RUND · {formatIntervalTimerClock(config.roundSeconds)} PRACY
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Zamknij timer" onPress={exitTimer} style={styles.closeButton}>
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.clockArea} onLayout={(event) => setClockHeight(event.nativeEvent.layout.height)}>
        <Text style={[styles.phaseLabel, isWarning && styles.warningText]}>{phaseLabel}</Text>
        {snapshot.phase === 'complete' ? (
          <Text style={styles.completeMessage}>Świetna robota!</Text>
        ) : (
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={[styles.clock, { fontSize: clockSize, lineHeight: clockSize + 4 }, isWarning && styles.warningText]}>
            {formatIntervalTimerClock(snapshot.remainingSeconds)}
          </Text>
        )}
        {snapshot.phase !== 'complete' ? (
          <Text style={styles.roundLabel}>
            RUNDA {snapshot.round} <Text style={styles.roundDivider}>/</Text> {config.rounds}
          </Text>
        ) : null}
      </View>

      <View style={styles.footer}>
        {snapshot.phase === 'complete' ? (
          <View style={styles.completionActions}>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.saveStatus,
                saveState === 'error' && styles.saveError,
                saveState === 'saved' && styles.savedStatus,
              ]}>
              {saveState === 'saving'
                ? 'Zapisywanie sesji…'
                : saveState === 'saved'
                  ? 'Sesja zapisana w historii treningów'
                  : saveState === 'error'
                    ? saveError
                    : 'Zapisywanie sesji…'}
            </Text>
            {saveState === 'error' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void saveCompletedSession()}
                style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}>
                <Text style={styles.retryText}>SPRÓBUJ PONOWNIE</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={exitTimer}
              style={({ pressed }) => [styles.doneButton, pressed && styles.pressed]}>
              <Text style={styles.doneText}>ZAKOŃCZ</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.controls}>
            <Pressable accessibilityRole="button" accessibilityLabel="Odejmij 15 sekund" onPress={() => adjustTime(-15)} style={styles.timerButton}>
              <Text style={styles.timerButtonText}>‹  −15 s</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={togglePause} style={[styles.timerButton, styles.pauseButton]}>
              <Text style={styles.timerButtonText}>{paused ? 'Wznów' : 'Pauza'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Dodaj 15 sekund" onPress={() => adjustTime(15)} style={styles.timerButton}>
              <Text style={styles.timerButtonText}>+15 s  ›</Text>
            </Pressable>
          </View>
        )}
        {Platform.OS === 'web' && height > width ? (
          <Text style={styles.infoMessage}>Obróć urządzenie poziomo, aby wygodniej korzystać z timera.</Text>
        ) : null}
        {audioError ? (
          <View style={styles.audioRecovery}>
            <Text accessibilityRole="alert" style={styles.infoMessage}>{audioError}</Text>
            {Platform.OS === 'web' && (
              <Pressable accessibilityRole="button" onPress={playBeep} style={styles.audioRetry}>
                <Text style={styles.timerButtonText}>Sprawdź dźwięk</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'stretch',
    backgroundColor: '#050706',
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  warningScreen: {
    backgroundColor: '#A71920',
  },
  topbar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  topbarActions: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#171e18',
  },
  closeText: { color: '#F3F6F0', fontSize: 26, lineHeight: 28 },
  discipline: {
    color: '#A3E635',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  sessionSummary: {
    color: 'rgba(240,245,237,0.58)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  clockArea: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: 0,
    overflow: 'hidden',
  },
  phaseLabel: {
    color: '#A3E635',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  warningText: {
    color: '#FFFFFF',
  },
  clock: {
    color: '#F3F6F0',
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
    includeFontPadding: false,
    marginVertical: 2,
    textAlign: 'center',
  },
  roundLabel: {
    color: '#D5DED3',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 2,
  },
  roundDivider: {
    color: 'rgba(240,245,237,0.45)',
  },
  completeMessage: {
    color: '#F3F6F0',
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: -1,
    marginVertical: 10,
    textAlign: 'center',
  },
  footer: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
  },
  controls: { flexDirection: 'row', gap: 8 },
  timerButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#202820',
  },
  pauseButton: { backgroundColor: '#314b1f' },
  timerButtonText: { color: '#F3F6F0', fontSize: 13, fontWeight: '800' },
  completionActions: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
  },
  saveStatus: {
    color: '#D5DED3',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  saveError: {
    color: '#FFB2A7',
  },
  savedStatus: {
    color: '#C6F57A',
  },
  retryButton: {
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  doneButton: {
    alignItems: 'center',
    backgroundColor: '#A3E635',
    borderRadius: 12,
    justifyContent: 'center',
    minHeight: 38,
    paddingHorizontal: 18,
  },
  doneText: {
    color: '#11170B',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  audioRecovery: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 },
  audioRetry: { minHeight: 36, paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center', backgroundColor: '#202820' },
  infoMessage: {
    color: '#D5B66A',
    fontSize: 10,
    marginTop: 5,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});

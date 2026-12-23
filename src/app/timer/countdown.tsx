import { AmbientBackground } from '@/components/ambient-background';
import { StatusBar } from 'expo-status-bar';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useIntervalTimerAudio } from '@/components/interval-timer-audio-provider';
import { useTimerKeepAwake } from '@/hooks/use-timer-keep-awake';
import {
  getIntervalTimerRouteParams,
  parseIntervalTimerConfig,
} from '@/lib/interval-timer';

export default function IntervalTimerCountdownScreen() {
  useTimerKeepAwake();
  const router = useRouter();
  const params = useLocalSearchParams<{
    discipline?: string | string[];
    rounds?: string | string[];
    roundMinutes?: string | string[];
    roundSeconds?: string | string[];
    breakMinutes?: string | string[];
    breakSeconds?: string | string[];
    startedAt?: string | string[];
  }>();
  const { audioError, playBeep } = useIntervalTimerAudio();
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
  const [remainingSeconds, setRemainingSeconds] = useState(10);
  const lastCueRef = useRef<number | null>(null);

  useEffect(() => {
    if (!config || !validStartTime) return;

    const countdownEndsAt = startedAt + 10_000;
    let transitionTimeout: ReturnType<typeof setTimeout> | null = null;
    let transitioned = false;

    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((countdownEndsAt - Date.now()) / 1000));
      setRemainingSeconds((current) => current === remaining ? current : remaining);

      if (remaining > 0 && remaining <= 3 && lastCueRef.current !== remaining) {
        lastCueRef.current = remaining;
        playBeep();
      }

      if (remaining === 0 && !transitioned) {
        transitioned = true;
        playBeep();
        transitionTimeout = setTimeout(() => {
          const timerStartedAt = Date.now();
          router.replace({
            pathname: '/timer/session',
            params: {
              ...getIntervalTimerRouteParams(config),
              startedAt: String(timerStartedAt),
            },
          });
        }, 450);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 100);
    return () => {
      clearInterval(interval);
      if (transitionTimeout !== null) clearTimeout(transitionTimeout);
    };
  }, [config, playBeep, router, startedAt, validStartTime]);

  if (!config || !validStartTime) return <Redirect href="/timer/setup" />;

  return (
    <View style={styles.screen}>
      <AmbientBackground />
      <Stack.Screen options={{ orientation: 'portrait' }} />
      <StatusBar hidden />
      <Text style={styles.eyebrow}>PRZYGOTUJ SIĘ</Text>
      <Text style={styles.discipline}>{config.discipline.toUpperCase()}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.countdown}>
        {remainingSeconds}
      </Text>
      <Text style={styles.caption}>
        {remainingSeconds > 0 ? 'ODŁÓŻ TELEFON I ZAJMIJ POZYCJĘ' : 'START'}
      </Text>
      <Text style={styles.details}>
        {config.rounds} rund · {Math.floor(config.roundSeconds / 60)}:
        {String(config.roundSeconds % 60).padStart(2, '0')} pracy
      </Text>
      {audioError ? <Text style={styles.audioMessage}>{audioError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'center',
    backgroundColor: '#050706',
    flex: 1,
    justifyContent: 'center',
    padding: 28,
  },
  eyebrow: {
    color: '#A3E635',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2.2,
  },
  discipline: {
    color: '#9AA39A',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginTop: 12,
  },
  countdown: {
    color: '#F3F6F0',
    fontSize: 196,
    fontVariant: ['tabular-nums'],
    fontWeight: '900',
    includeFontPadding: false,
    lineHeight: 220,
    marginVertical: 4,
    textAlign: 'center',
  },
  caption: {
    color: '#D5DED3',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.6,
    textAlign: 'center',
  },
  details: {
    color: '#737E73',
    fontSize: 12,
    marginTop: 24,
  },
  audioMessage: {
    color: '#D5B66A',
    fontSize: 11,
    marginTop: 14,
    textAlign: 'center',
  },
});

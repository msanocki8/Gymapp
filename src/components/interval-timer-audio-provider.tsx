import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';

type IntervalTimerAudioContextValue = {
  audioError: string | null;
  playBeep: () => void;
  playFinish: () => void;
  stopSound: () => void;
};

const IntervalTimerAudioContext = createContext<IntervalTimerAudioContextValue | null>(null);

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const player = useAudioPlayer(require('../../assets/audio/timer-tone.wav'));
  const stopTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const reportAudioError = useCallback((error: unknown) => {
    console.warn('Nie udało się odtworzyć sygnału timera.', error);
    setAudioError('Dźwięk jest niedostępny. Timer będzie działać bez sygnałów.');
  }, []);

  useEffect(() => {
    let active = true;
    void setAudioModeAsync({ playsInSilentMode: true }).catch((error: unknown) => {
      if (!active) return;
      reportAudioError(error);
    });
    return () => {
      active = false;
    };
  }, [reportAudioError]);

  const stopSound = useCallback(() => {
    if (stopTimeout.current !== null) {
      clearTimeout(stopTimeout.current);
      stopTimeout.current = null;
    }
    try {
      player.pause();
    } catch (error) {
      reportAudioError(error);
    }
  }, [player, reportAudioError]);

  useEffect(() => () => {
    if (stopTimeout.current !== null) clearTimeout(stopTimeout.current);
  }, []);

  const playTone = useCallback((short: boolean) => {
    try {
      stopSound();
      void player.seekTo(0).catch(reportAudioError);
      player.play();
      // Both signals use the same player unlocked by the initial Start tap.
      if (short) stopTimeout.current = setTimeout(stopSound, 220);
    } catch (error) {
      reportAudioError(error);
    }
  }, [player, reportAudioError, stopSound]);

  const playBeep = useCallback(() => playTone(true), [playTone]);
  const playFinish = useCallback(() => playTone(false), [playTone]);

  const value = useMemo(
    () => ({ audioError, playBeep, playFinish, stopSound }),
    [audioError, playBeep, playFinish, stopSound],
  );

  return (
    <IntervalTimerAudioContext.Provider value={value}>
      {children}
    </IntervalTimerAudioContext.Provider>
  );
}

export function useIntervalTimerAudio() {
  const context = useContext(IntervalTimerAudioContext);
  if (!context) {
    throw new Error('useIntervalTimerAudio must be used inside IntervalTimerAudioProvider');
  }
  return context;
}

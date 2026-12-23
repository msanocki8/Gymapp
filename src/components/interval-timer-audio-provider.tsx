import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';


import { IntervalTimerAudioContext } from './interval-timer-audio-context';
export { useIntervalTimerAudio } from './interval-timer-audio-context';

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const player = useAudioPlayer(require('../../assets/audio/timer-tone.wav'));
  const signalId = useRef(0);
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
    signalId.current += 1;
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
      const id = signalId.current;
      const start = () => {
        if (id !== signalId.current) return;
        player.play();
        if (short) stopTimeout.current = setTimeout(stopSound, 220);
      };
      void player.seekTo(0).then(start).catch(reportAudioError);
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

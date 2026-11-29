import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';

type IntervalTimerAudioContextValue = {
  audioError: string | null;
  playBeep: () => void;
};

const IntervalTimerAudioContext = createContext<IntervalTimerAudioContextValue | null>(null);

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const player = useAudioPlayer(require('../../assets/audio/timer-beep.wav'));
  const [audioError, setAudioError] = useState<string | null>(null);

  const reportAudioError = useCallback((error: unknown) => {
    console.error('Nie udało się odtworzyć sygnału timera.', error);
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

  const playBeep = useCallback(() => {
    try {
      void player.seekTo(0).catch(reportAudioError);
      player.play();
    } catch (error) {
      reportAudioError(error);
    }
  }, [player, reportAudioError]);

  const value = useMemo(
    () => ({ audioError, playBeep }),
    [audioError, playBeep],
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

import { createContext, useContext } from 'react';

type IntervalTimerAudioContextValue = {
  audioError: string | null;
  playBeep: () => void;
  playFinish: () => void;
  stopSound: () => void;
};

export const IntervalTimerAudioContext = createContext<IntervalTimerAudioContextValue | null>(null);

export function useIntervalTimerAudio() {
  const context = useContext(IntervalTimerAudioContext);
  if (!context) {
    throw new Error('useIntervalTimerAudio must be used inside IntervalTimerAudioProvider');
  }
  return context;
}

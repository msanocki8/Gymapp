import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { IntervalTimerAudioContext } from './interval-timer-audio-context';

export { useIntervalTimerAudio } from './interval-timer-audio-context';

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const audio = useRef<AudioContext | null>(null);
  const tone = useRef<OscillatorNode | null>(null);
  const request = useRef(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const stopSound = useCallback(() => {
    request.current += 1;
    tone.current?.stop();
    tone.current = null;
  }, []);

  useEffect(() => () => {
    stopSound();
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }, [stopSound]);

  const playTone = useCallback((duration: number) => {
    stopSound();
    const id = request.current;
    const play = async () => {
      // The setup screen calls playBeep directly from the Start tap.
      const context = audio.current ??= new AudioContext();
      if (context.state !== 'running') await context.resume();
      if (request.current !== id) return;

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime;
      const end = start + duration;
      oscillator.frequency.value = 950;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.75, start + 0.008);
      gain.gain.setValueAtTime(0.75, end - 0.03);
      gain.gain.linearRampToValueAtTime(0, end);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        if (tone.current === oscillator) tone.current = null;
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end);
      tone.current = oscillator;
      setAudioError(null);
    };
    void play().catch(() => {
      if (request.current === id) setAudioError('Nie udało się odtworzyć sygnału timera.');
    });
  }, [stopSound]);

  const playBeep = useCallback(() => playTone(0.22), [playTone]);
  const playFinish = useCallback(() => playTone(3), [playTone]);
  const value = useMemo(() => ({ audioError, playBeep, playFinish, stopSound }), [audioError, playBeep, playFinish, stopSound]);

  return <IntervalTimerAudioContext.Provider value={value}>{children}</IntervalTimerAudioContext.Provider>;
}

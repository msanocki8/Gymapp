import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { IntervalTimerAudioContext } from './interval-timer-audio-context';

export { useIntervalTimerAudio } from './interval-timer-audio-context';

type TimerAudioSession = { type: string };

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const audio = useRef<AudioContext | null>(null);
  const restoreAudioMode = useRef<(() => void) | null>(null);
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
    restoreAudioMode.current?.();
    restoreAudioMode.current = null;
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }, [stopSound]);

  const playTone = useCallback((duration: number) => {
    stopSound();
    const id = request.current;
    const play = async () => {
      // The setup screen calls playBeep directly from the Start tap.
      if (!audio.current) {
        const session = (navigator as Navigator & { audioSession?: TimerAudioSession }).audioSession;
        if (session) {
          try {
            const previousType = session.type;
            session.type = 'playback';
            restoreAudioMode.current = () => {
              try {
                if (session.type === 'playback') session.type = previousType;
              } catch {
                // The system can close the audio session when leaving the app.
              }
            };
          } catch {
            // Continue with the browser's default audio routing.
          }
        }
        audio.current = new AudioContext();
      }
      const context = audio.current;
      if (context.state !== 'running') await context.resume();
      if (context.state !== 'running') throw new Error('Audio context did not resume');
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

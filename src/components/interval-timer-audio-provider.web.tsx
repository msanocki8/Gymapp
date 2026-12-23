import { Asset } from 'expo-asset';
import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { IntervalTimerAudioContext } from './interval-timer-audio-context';

export { useIntervalTimerAudio } from './interval-timer-audio-context';

type PlaybackSession = { type: 'auto' | 'playback' };

function getPlaybackSession() {
  return (navigator as Navigator & { audioSession?: PlaybackSession }).audioSession;
}

function usesMediaPlayback() {
  const appleStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (appleStandalone || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) {
    return true;
  }
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function IntervalTimerAudioProvider({ children }: PropsWithChildren) {
  const audio = useRef<AudioContext | null>(null);
  const media = useRef<HTMLAudioElement | null>(null);
  const mediaTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousSession = useRef<{ session: PlaybackSession; type: PlaybackSession['type'] } | null>(null);
  const tone = useRef<OscillatorNode | null>(null);
  const request = useRef(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const stopSound = useCallback(() => {
    request.current += 1;
    tone.current?.stop();
    tone.current = null;
    if (mediaTimeout.current !== null) {
      clearTimeout(mediaTimeout.current);
      mediaTimeout.current = null;
    }
    media.current?.pause();
  }, []);

  useEffect(() => () => {
    stopSound();
    const session = previousSession.current;
    if (session) session.session.type = session.type;
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }, [stopSound]);

  const playTone = useCallback((duration: number) => {
    stopSound();
    const id = request.current;
    const play = async () => {
      // Safari can run Web Audio while routing it through the silent-mode audio category.
      const session = getPlaybackSession();
      if (session && !previousSession.current) {
        const previousType = session.type;
        try {
          session.type = 'playback';
          previousSession.current = { session, type: previousType };
        } catch {
          // Some embedded browsers expose the API without permitting category changes.
        }
      }

      // Keep the same media element unlocked by the Start or Test sound tap.
      if (usesMediaPlayback()) {
        const player = media.current ??= new Audio(Asset.fromModule(require('../../assets/audio/timer-tone.wav')).uri);
        player.muted = false;
        player.volume = 1;
        player.currentTime = 0;
        await player.play();
        if (request.current !== id) return;
        if (duration < 3) mediaTimeout.current = setTimeout(stopSound, duration * 1000);
        setAudioError(null);
        return;
      }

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

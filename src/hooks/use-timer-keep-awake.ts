import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId } from 'react';

let nextLock = 0;

export function useTimerKeepAwake() {
  const id = useId();

  useEffect(() => {
    const tag = `gym-timer-${id}-${++nextLock}`;
    const activation = activateKeepAwakeAsync(tag).then(
      () => true,
      () => false,
    );

    return () => {
      // The browser can deny or delay the request. Release only after it succeeds.
      void activation.then((active) => active ? deactivateKeepAwake(tag) : undefined).catch(() => {
        // Wake locks are optional and can also be revoked by the browser.
      });
    };
  }, [id]);
}

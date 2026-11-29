import { Stack } from 'expo-router';

import { IntervalTimerAudioProvider } from '@/components/interval-timer-audio-provider';

export default function TimerLayout() {
  return (
    <IntervalTimerAudioProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#050706' },
          orientation: 'portrait',
        }}>
        <Stack.Screen name="setup" />
        <Stack.Screen name="countdown" />
        <Stack.Screen name="session" options={{ orientation: 'landscape' }} />
      </Stack>
    </IntervalTimerAudioProvider>
  );
}

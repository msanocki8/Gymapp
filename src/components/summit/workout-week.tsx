import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { DEFAULT_WEEK_THEME, isWeekTheme } from '@/lib/week-theme';
import { SummitFrame } from './frame';
import { weekThemeArtworkScript } from './week-theme-art';

type Day = { key: string; label: string; today: boolean; done: boolean };

export function WorkoutWeek({ week, done }: { week: Day[]; done: number }) {
  const router = useRouter();
  const { user, weeklyWorkoutGoal } = useAuth();
  const stored: unknown = user?.user_metadata.week_theme;
  const theme = isWeekTheme(stored) ? stored : DEFAULT_WEEK_THEME;
  const [height, setHeight] = useState(78);
  const snapshot = JSON.stringify({ week, done, goal: weeklyWorkoutGoal }).replace(/</g, '\\u003c');
  const html = `<!doctype html><html lang="pl"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      html,body{margin:0;overflow:hidden;background:transparent;color-scheme:only light;font-family:system-ui,sans-serif}
      .weekArtwork{position:relative}
      svg{display:block;width:100%;height:auto;text-anchor:middle;letter-spacing:-.3px}
      button{position:absolute;top:0;bottom:0;padding:0;border:0;border-radius:10px;background:transparent;cursor:pointer}
      button:active{background:#a3e63524}
    </style><body><main></main><script>
    ${weekThemeArtworkScript}
    const esc = value => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    function send(message) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(message);
      else window.parent.postMessage(message, '*');
    }
    const root = document.querySelector('main');
    root.innerHTML = renderWeekTheme('${theme}', ${snapshot}, 'workout', true);
    root.onclick = event => {
      const button = event.target.closest('[data-day]');
      if (button) send(button.dataset.day);
    };
    send('height:' + root.querySelector('svg').viewBox.baseVal.height);
    </script></body></html>`;

  function onMessage(message: string) {
    if (message.startsWith('height:')) {
      const value = Number(message.slice(7));
      if (value >= 40 && value <= 160) setHeight(value);
    } else if (/^[0-6]$/.test(message)) {
      router.push({ pathname: '/history-calendar', params: { day: week[Number(message)].key } });
    }
  }

  return (
    <View style={{ width: '100%', aspectRatio: 420 / height }}>
      <SummitFrame html={html} onMessage={onMessage} transparent />
    </View>
  );
}

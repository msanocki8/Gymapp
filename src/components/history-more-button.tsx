import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { WorkoutSession } from '@/hooks/use-gym-app';
import { recentDays } from '@/lib/training-calendar';

/** „Więcej · kalendarz, N starszych” + pasek ostatnich 14 dni pod spodem. */
export function HistoryMoreButton({ sessions, shown, onPress }: { sessions: readonly WorkoutSession[]; shown: number; onPress: () => void }) {
  const older = Math.max(0, sessions.length - shown);
  const days = recentDays(sessions, 14);
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Więcej – kalendarz treningów"
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label}>Więcej</Text>
        <Text style={styles.hint}>· kalendarz{older > 0 ? `, ${older} starszych` : ''}</Text>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
      <View accessibilityLabel="Ostatnie 14 dni" style={styles.strip}>
        {days.map((on, index) => (
          <View key={index} style={[styles.day, on && styles.dayOn]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  button: {
    alignItems: 'center',
    backgroundColor: 'rgba(163,230,53,0.06)',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: 18,
    borderWidth: 1.5,
    columnGap: 6,
    flexDirection: 'row',
    height: 50,
    justifyContent: 'center',
  },
  label: { color: '#D9F99D', fontSize: 14, fontWeight: '900' },
  hint: { color: '#7F8983', fontSize: 12, fontWeight: '700' },
  chevron: { color: '#D9F99D', fontSize: 16, fontWeight: '900', marginLeft: 2 },
  strip: { columnGap: 6, flexDirection: 'row', justifyContent: 'center' },
  day: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, height: 8, width: 8 },
  dayOn: { backgroundColor: '#4ADE80' },
  pressed: { opacity: 0.8 },
});

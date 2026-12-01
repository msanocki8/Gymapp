import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ObsidianCard } from '@/components/obsidian-card';
import type { WorkoutSession } from '@/hooks/use-gym-app';

const MONTHS = ['STY', 'LUT', 'MAR', 'KWI', 'MAJ', 'CZE', 'LIP', 'SIE', 'WRZ', 'PAŹ', 'LIS', 'GRU'];

/** Karta treningu z Historii (kafelek daty, nazwa, focus, minuty, ćwiczenia). */
export function HistorySessionCard({ session, onPress }: { session: WorkoutSession; onPress: () => void }) {
  const date = new Date(session.completedAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Zobacz szczegóły treningu ${session.name} z ${session.date}`}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}>
      <ObsidianCard contentStyle={styles.row}>
        <View style={styles.dateTile}>
          <Text style={styles.dateDay}>{date.getDate()}</Text>
          <Text style={styles.dateMonth}>{MONTHS[date.getMonth()]}</Text>
        </View>
        <View style={styles.copy}>
          <Text numberOfLines={1} style={styles.title}>{session.name}</Text>
          <Text numberOfLines={1} style={styles.focus}>{session.focus}</Text>
        </View>
        <View style={styles.meta}>
          <Text style={styles.duration}>{session.duration} min</Text>
          <Text style={styles.exercises}>{session.completedExercises}/{session.totalExercises} ćw.</Text>
        </View>
        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={14} tintColor="#A3E635" />
      </ObsidianCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  dateTile: {
    alignItems: 'center',
    backgroundColor: '#0B0D0B',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 6,
    width: 46,
  },
  dateDay: { color: '#F5F7F6', fontSize: 17, fontWeight: '900', lineHeight: 19 },
  dateMonth: { color: '#A3E635', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8 },
  copy: { flex: 1, minWidth: 0 },
  title: { color: '#F5F7F6', fontSize: 15, fontWeight: '900' },
  focus: { color: '#7F8983', fontSize: 12, marginTop: 2 },
  meta: { alignItems: 'flex-end' },
  duration: { color: '#F5F7F6', fontSize: 14, fontWeight: '900' },
  exercises: { color: '#4ADE80', fontSize: 11, fontWeight: '800', marginTop: 2 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
});

import { Platform, StyleSheet, Text, View } from 'react-native';

import { GymFlame } from '@/components/gym-flame';

type TrainingDay = { label: string; done: boolean; today: boolean };

export function TrainingWeek({ days, done, goal }: {
  days: readonly TrainingDay[];
  done: number | string;
  goal: number;
}) {
  return (
    <View className="w-full">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-2 w-2 rounded-full bg-neon-lime" style={styles.dot} />
          <Text className="text-[11px] font-black tracking-[2px] text-text-muted">TWÓJ TYDZIEŃ</Text>
        </View>
        <Text className="text-[13px] font-semibold text-neon-lime">{done} / {goal} cel</Text>
      </View>
      <View className="mt-4 flex-row justify-between">
        {days.map((day, index) => (
          <View
            key={index}
            accessible
            accessibilityLabel={`${day.label}${day.today ? ', dzisiaj' : ''}${day.done ? ', trening zrobiony' : ''}`}
            className="items-center gap-1">
            <GymFlame size={25} variant={day.done ? 'lit' : day.today ? 'today' : 'off'} />
            <Text className={`text-[10px] font-bold ${day.today ? 'text-neon-lime' : 'text-text-muted'}`}>
              {day.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: Platform.select({
    web: { boxShadow: '0 0 10px rgba(163, 230, 53, 0.65)' },
    default: {
      shadowColor: '#A3E635',
      shadowOpacity: 0.75,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 0 },
    },
  }),
});

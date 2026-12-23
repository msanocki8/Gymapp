import { LinearGradient } from 'expo-linear-gradient';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { formatKcal } from '@/components/diet/diet-summary-card';
import { ObsidianCard } from '@/components/obsidian-card';
import type { Macros, MealKey } from '@/lib/nutrition';
import type { DietEntry } from '@/services/diet-repository';

type CrossPlatformShadow = ViewStyle & { boxShadow?: string };

const mealPaths: Record<MealKey, string> = {
  breakfast: 'M2 17H22M5 21H19M6 17A6 6 0 0 1 18 17M12 3V6M3 8L5 10M21 8L19 10M1 13H3M21 13H23',
  lunch: 'M2 18H22M4 21H20M3 18A9 9 0 0 1 21 18M12 9V6M10 6H14M7 15Q8 12 11 12',
  dinner: 'M20 14A9 9 0 1 1 10 3A8 8 0 0 0 20 14ZM17 3V9M14 6H20M22 10V11',
  snack: 'M12 8C1 1 1 20 8 21Q12 19 16 21C23 20 23 1 12 8M12 6Q12 2 17 2Q17 6 12 6',
};

const addGlow: CrossPlatformShadow = Platform.select<CrossPlatformShadow>({
  web: { boxShadow: '0 0 12px rgba(163, 230, 53, 0.35)' },
  default: { elevation: 5, shadowColor: '#A3E635', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.35, shadowRadius: 8 },
}) ?? {};

function amount(value: number) {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

export function MealSection({
  meal,
  label,
  total,
  entries,
  onAdd,
  onRemove,
}: {
  meal: MealKey;
  label: string;
  total: Macros;
  entries: DietEntry[];
  onAdd: () => void;
  onRemove: (entry: DietEntry) => void;
}) {
  return (
    <ObsidianCard contentStyle={styles.content}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" accessible={false}>
            <Path d={mealPaths[meal]} stroke="#B2EE37" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
        <View style={styles.titles}>
          <Text style={styles.title}>{label}</Text>
          {entries.length > 0 && (
            <Text style={styles.subtitle}>B {Math.round(total.protein)} · W {Math.round(total.carbs)} · T {Math.round(total.fat)}</Text>
          )}
        </View>
        {entries.length > 0 && <Text style={styles.total}>{formatKcal(total.kcal)} <Text style={styles.subtitle}>kcal</Text></Text>}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Dodaj coś do: ${label}`}
            hitSlop={6}
            onPress={onAdd}
            style={({ pressed }) => [entries.length === 0 && addGlow, styles.addWrap, pressed && styles.pressed]}>
            <LinearGradient colors={entries.length ? ['#1D2D1A', '#152414'] : ['#22C55E', '#A3E635']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.add}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path d="M12 5v14M5 12h14" stroke={entries.length ? "#B2EE37" : "#06210D"} strokeWidth={3} strokeLinecap="round" />
              </Svg>
            </LinearGradient>
          </Pressable>
        </View>
      </View>

      {entries.map((entry) => (
          <View key={entry.id} style={styles.item}>
            <View style={styles.itemText}>
              <Text style={styles.itemName} numberOfLines={1}>{entry.name}</Text>
              <Text style={styles.itemMeta} numberOfLines={1}>
                {amount(entry.grams)} g · B {amount(entry.protein)} · W {amount(entry.carbs)} · T {amount(entry.fat)}
              </Text>
            </View>
            <Text style={styles.itemKcal}>{formatKcal(entry.kcal)} kcal</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Usuń ${entry.name} z ${label}`}
              hitSlop={8}
              onPress={() => onRemove(entry)}
              style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"
                  stroke="#A4B5A7"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          </View>
        ))}
    </ObsidianCard>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 12, paddingLeft: 14, paddingRight: 12, paddingTop: 12 },
  head: { alignItems: 'center', columnGap: 12, flexDirection: 'row' },
  icon: {
    alignItems: 'center',
    backgroundColor: '#172316',
    borderColor: 'rgba(163,230,53,0.28)',
    borderRadius: 14,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  total: { color: '#F5F7F2', fontSize: 14, fontWeight: '900', textAlign: 'right' },
  titles: { flex: 1, minWidth: 0 },
  title: { color: '#F5F7F2', fontSize: 15, fontWeight: '900' },
  subtitle: { color: '#7F8983', fontSize: 12 },
  actions: { alignItems: 'center', columnGap: 6, flexDirection: 'row' },
  addWrap: { borderRadius: 12 },
  add: { alignItems: 'center', borderRadius: 12, height: 36, justifyContent: 'center', width: 36 },
  item: {
    alignItems: 'center',
    borderTopColor: 'rgba(255,255,255,0.06)',
    borderTopWidth: 1,
    columnGap: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
  },
  itemText: { flex: 1, minWidth: 0 },
  itemName: { color: '#F5F7F2', fontSize: 13.5, fontWeight: '700' },
  itemMeta: { color: '#7F8983', fontSize: 11 },
  itemKcal: { color: '#A3E635', fontSize: 12.5, fontWeight: '800' },
  removeButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(163,230,53,0.06)',
    borderColor: 'rgba(163,230,53,0.16)',
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  pressed: { opacity: 0.75 },
});

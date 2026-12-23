import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { GymFlame } from '@/components/gym-flame';
import { HistorySessionCard } from '@/components/history-session-card';
import { ObsidianCard } from '@/components/obsidian-card';
import { WorkoutScreen } from '@/components/workout-ui';
import { useGymApp } from '@/hooks/use-gym-app';
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  dayKey,
  formatDayTitle,
  formatWeekRange,
  groupByDay,
  monthCells,
  parseDayKey,
  weeksOfMonth,
  workoutsLabel,
} from '@/lib/training-calendar';

const FLAME = 36;

function Chevron({ direction, disabled = false }: { direction: 'left' | 'right'; disabled?: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" opacity={disabled ? 0.25 : 1}>
      <Path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} stroke="#A3E635" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function HistoryCalendarScreen() {
  const router = useRouter();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const { sessions } = useGymApp();
  const [today] = useState(() => new Date());
  const todayKey = dayKey(today);
  const byDay = useMemo(() => groupByDay(sessions), [sessions]);

  const [initialDate] = useState(() => {
    if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
      const parsed = parseDayKey(day);
      if (dayKey(parsed) === day && day <= todayKey) return parsed;
    }
    return today;
  });
  const [month, setMonth] = useState(() => ({ year: initialDate.getFullYear(), month: initialDate.getMonth() }));
  const [selected, setSelected] = useState(() => {
    if (day === dayKey(initialDate)) return day;
    const latest = sessions[0];
    return latest ? dayKey(new Date(latest.completedAt)) : todayKey;
  });

  const cells = useMemo(() => monthCells(month.year, month.month), [month]);
  const weeks = useMemo(() => weeksOfMonth(month.year, month.month, byDay), [month, byDay]);
  const isCurrentMonth = month.year === today.getFullYear() && month.month === today.getMonth();
  const selectedSessions = byDay.get(selected) ?? [];

  const shiftMonth = (delta: number) => {
    if (delta > 0 && isCurrentMonth) return;
    setMonth(({ year, month: currentMonth }) => {
      const next = new Date(year, currentMonth + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <WorkoutScreen>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Wróć"
            hitSlop={8}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/history'))}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
            <Chevron direction="left" />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>HISTORIA</Text>
            <Text style={styles.title}>Kalendarz</Text>
          </View>
        </View>

        <View style={styles.monthBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Poprzedni miesiąc" hitSlop={10} onPress={() => shiftMonth(-1)}>
            <Chevron direction="left" />
          </Pressable>
          <Text style={styles.monthLabel}>{MONTH_NAMES[month.month]} {month.year}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Następny miesiąc" accessibilityState={{ disabled: isCurrentMonth }} disabled={isCurrentMonth} hitSlop={10} onPress={() => shiftMonth(1)}>
            <Chevron direction="right" disabled={isCurrentMonth} />
          </Pressable>
        </View>

        <ObsidianCard contentStyle={styles.calendar}>
          <View style={styles.grid}>
            {WEEKDAY_SHORT.map((label) => (
              <Text key={label} style={styles.weekday}>{label}</Text>
            ))}
            {cells.map((date, index) => {
              if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
              const key = dayKey(date);
              const daySessions = byDay.get(key) ?? [];
              const trained = daySessions.length > 0;
              const future = date > today && key !== todayKey;
              const isSelected = key === selected;
              const variant = trained ? 'lit' : key === todayKey ? 'today' : 'off';
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDayTitle(key)}${trained ? `, ${workoutsLabel(daySessions.length)}` : ''}`}
                  accessibilityState={{ selected: isSelected, disabled: future }}
                  disabled={future}
                  onPress={() => setSelected(key)}
                  style={[styles.cell, future && styles.future]}>
                  <View style={[styles.flameBox, isSelected && styles.flameSelected]}>
                    <GymFlame size={FLAME} variant={variant} />
                    {trained && key === todayKey ? (
                      <View pointerEvents="none" style={styles.todayOutline}>
                        <GymFlame size={FLAME} variant="today" />
                      </View>
                    ) : null}
                    <Text style={[styles.dayNumber, trained ? styles.dayNumberLit : key === todayKey ? styles.dayNumberToday : null]}>
                      {date.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ObsidianCard>

        <ObsidianCard contentStyle={styles.weeks}>
          {weeks.map((week, index) => (
            <View key={week.start.getTime()} style={[styles.weekRow, index === weeks.length - 1 && styles.weekRowLast]}>
              <Text style={styles.weekLabel} numberOfLines={1}>{formatWeekRange(week.start, week.end)}</Text>
              <View style={styles.weekBars}>
                {week.days.map((on, day) => (
                  <View key={day} style={[styles.weekBar, on && styles.weekBarOn]} />
                ))}
              </View>
              <Text style={styles.weekCount}>{week.count}×</Text>
            </View>
          ))}
        </ObsidianCard>

        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>{formatDayTitle(selected)}</Text>
          <Text style={styles.dayCount}>{selectedSessions.length ? workoutsLabel(selectedSessions.length) : 'bez treningu'}</Text>
        </View>
        {selectedSessions.length ? (
          <View style={styles.list}>
            {selectedSessions.map((session) => (
              <HistorySessionCard
                key={session.id}
                session={session}
                onPress={() => router.push({ pathname: '/(tabs)/history', params: { sessionId: session.id } })}
              />
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Tego dnia nie było treningu.</Text>
          </View>
        )}
      </ScrollView>
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, paddingBottom: 40, paddingHorizontal: 16, paddingTop: 12 },
  pressed: { opacity: 0.8 },
  header: { alignItems: 'center', columnGap: 12, flexDirection: 'row', marginBottom: 2 },
  back: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  eyebrow: { color: '#A3E635', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: '#F5F7F2', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  monthBar: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    height: 40,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  monthLabel: { color: '#F5F7F2', fontSize: 14, fontWeight: '900' },

  calendar: { paddingHorizontal: 10, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  weekday: { color: '#5F6962', fontSize: 10.5, fontWeight: '900', marginBottom: 2, textAlign: 'center', width: '14.2857%' },
  cell: { alignItems: 'center', height: 44, justifyContent: 'center', width: '14.2857%' },
  future: { opacity: 0.3 },
  flameBox: { alignItems: 'center', borderColor: 'transparent', borderRadius: 10, borderWidth: 1.5, height: 44, justifyContent: 'center', width: 42 },
  flameSelected: { borderColor: '#A3E635' },
  todayOutline: { alignItems: 'center', bottom: 0, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 },
  dayNumber: { color: '#5F6962', fontSize: 11.5, fontVariant: ['tabular-nums'], fontWeight: '900', marginTop: 8, position: 'absolute' },
  dayNumberLit: { color: '#06210D' },
  dayNumberToday: { color: '#4ADE80' },

  weeks: { paddingVertical: 2 },
  weekRow: {
    alignItems: 'center',
    borderBottomColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1,
    columnGap: 10,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  weekRowLast: { borderBottomWidth: 0 },
  weekLabel: { color: '#7F8983', fontSize: 10.5, fontWeight: '800', width: 92 },
  weekBars: { columnGap: 3, flex: 1, flexDirection: 'row' },
  weekBar: { backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 2, flex: 1, height: 8 },
  weekBarOn: { backgroundColor: '#86D93A' },
  weekCount: { color: '#F5F7F2', fontSize: 12.5, fontWeight: '900', textAlign: 'right', width: 40 },

  dayHeader: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  dayTitle: { color: '#F5F7F2', fontSize: 16, fontWeight: '900' },
  dayCount: { color: '#7F8983', fontSize: 11.5, fontWeight: '700' },
  list: { gap: 10 },
  empty: { borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, borderStyle: 'dashed', borderWidth: 1.5, padding: 14 },
  emptyText: { color: '#5F6962', fontSize: 12.5, textAlign: 'center' },
});

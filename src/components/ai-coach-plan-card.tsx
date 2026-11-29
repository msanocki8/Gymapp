import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { AiCoachWorkoutPlan } from '@/lib/ai-coach-plan';

type AiCoachPlanCardProps = {
  plan: AiCoachWorkoutPlan;
  isSaving: boolean;
  isSaved: boolean;
  saveError?: string;
  onSave: () => void;
};

export function AiCoachPlanCard({
  plan,
  isSaving,
  isSaved,
  saveError,
  onSave,
}: AiCoachPlanCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.titleGroup}>
          <Text style={styles.eyebrow}>PLAN TRENINGOWY</Text>
          <Text style={styles.title}>{plan.name}</Text>
          <Text style={styles.subtitle}>{plan.focus} · {plan.duration} min</Text>
        </View>
        <View style={styles.planIcon}>
          <SymbolView
            name={{ ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' }}
            size={18}
            tintColor="#A3E635"
          />
        </View>
      </View>

      <View style={styles.table}>
        <View style={[styles.row, styles.tableHeader]}>
          <Text style={[styles.columnHeader, styles.exerciseColumn]}>ĆWICZENIE</Text>
          <Text style={[styles.columnHeader, styles.setsColumn]}>SERIE</Text>
          <Text style={[styles.columnHeader, styles.targetColumn]}>POWT. / RIR</Text>
        </View>
        {plan.exercises.map((exercise, index) => {
          const firstSet = exercise.sets[0];
          const sameTarget = exercise.sets.every((set) =>
            set.reps === firstSet?.reps && set.targetRir === firstSet.targetRir);

          return (
            <View key={`${exercise.name}-${index}`} style={styles.row}>
              <Text style={[styles.exerciseName, styles.exerciseColumn]}>{exercise.name}</Text>
              <Text style={[styles.setCount, styles.setsColumn]}>{exercise.sets.length}</Text>
              <View style={[styles.targetColumn, styles.targetValues]}>
                {sameTarget && firstSet ? (
                  <Text style={styles.targetText}>{firstSet.reps} · RIR {firstSet.targetRir}</Text>
                ) : exercise.sets.map((set, setIndex) => (
                  <Text key={`${setIndex}-${set.reps}-${set.targetRir}`} style={styles.targetText}>
                    {setIndex + 1}. {set.reps} · RIR {set.targetRir}
                  </Text>
                ))}
              </View>
            </View>
          );
        })}
      </View>

      {saveError ? <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isSaving || isSaved }}
        disabled={isSaving || isSaved}
        onPress={onSave}
        style={({ pressed }) => [
          styles.saveButton,
          isSaved && styles.savedButton,
          pressed && !isSaving && !isSaved && styles.pressed,
        ]}>
        {isSaving ? (
          <ActivityIndicator color="#07150C" size="small" />
        ) : (
          <SymbolView
            name={isSaved
              ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }
              : { ios: 'plus.circle.fill', android: 'add_circle', web: 'add_circle' }}
            size={19}
            tintColor="#07150C"
          />
        )}
        <Text style={styles.saveButtonText}>
          {isSaved ? 'Dodano! ✓' : isSaving ? 'Zapisywanie…' : 'Dodaj do swoich treningów'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(15, 23, 18, 0.96)',
    borderColor: 'rgba(163, 230, 53, 0.28)',
    borderRadius: 20,
    borderWidth: 1,
    gap: 14,
    padding: 14,
  },
  heading: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  titleGroup: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  eyebrow: {
    color: '#A3E635',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  title: {
    color: '#F5F7F6',
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    color: '#9AA69F',
    fontSize: 11,
  },
  planIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(163, 230, 53, 0.1)',
    borderColor: 'rgba(163, 230, 53, 0.18)',
    borderRadius: 13,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  table: {
    borderTopColor: 'rgba(255,255,255,0.1)',
    borderTopWidth: 1,
  },
  row: {
    alignItems: 'flex-start',
    borderBottomColor: 'rgba(255,255,255,0.075)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 9,
  },
  tableHeader: {
    alignItems: 'center',
    paddingBottom: 7,
    paddingTop: 9,
  },
  columnHeader: {
    color: '#79867D',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.45,
  },
  exerciseColumn: {
    flex: 1,
    minWidth: 0,
  },
  setsColumn: {
    textAlign: 'center',
    width: 32,
  },
  targetColumn: {
    textAlign: 'right',
    width: 108,
  },
  exerciseName: {
    color: '#E8EEE9',
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
  },
  setCount: {
    color: '#D5DED8',
    fontSize: 11,
    fontWeight: '700',
  },
  targetValues: {
    alignItems: 'flex-end',
    gap: 2,
  },
  targetText: {
    color: '#B9C9BA',
    fontSize: 10,
    lineHeight: 15,
    textAlign: 'right',
  },
  error: {
    color: '#FCA5A5',
    fontSize: 11,
    lineHeight: 16,
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: '#A3E635',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 10,
  },
  savedButton: {
    backgroundColor: '#86C82B',
  },
  saveButtonText: {
    color: '#07150C',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.76,
  },
});

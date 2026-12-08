/**
 * Karta ćwiczenia otwierana małym „i” w bibliotece – wzór: podglad-dodawanie-cwiczen-film.html.
 * ✕ / nazwa · zakładki O ćwiczeniu / Rekordy / Historia · zdjęcie · „Jak wykonać?” · pracujące mięśnie
 * (przód + tył: główne limonka, pomocnicze turkus) · kafelki mięśni · sprzęt · „Zaznacz do dodania”.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { CustomExerciseBodyMap } from '@/components/custom-exercise/custom-exercise-body-map';
import { ExerciseTechniquePreview } from '@/components/exercise-technique-preview';
import type { Exercise } from '@/constants/exercise-library';
import { useGymApp } from '@/hooks/use-gym-app';
import { muscleShort } from '@/lib/custom-exercises';
import type { MuscleRoles } from '@/lib/custom-exercises';
import { formatKg, formatSets, getExerciseHistory, getExerciseRecords } from '@/lib/exercise-stats';
import { exerciseMuscleMappings } from '@/lib/muscle-volume';
import type { MuscleId } from '@/lib/muscle-volume';

const LIME = '#A3E635';
const GREEN = '#22C55E';
const CYAN = '#28C5D9';
const TEXT = '#F4F7F5';
const SUB = '#9AA59E';
const MUTE = '#5F6A63';

type Tab = 'about' | 'records' | 'history';

function imageSource(image: Exercise['image']): ImageSourcePropType | null {
  if (typeof image === 'number') return image;
  if (typeof image === 'string' && image.startsWith('http')) return { uri: image };
  return null;
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
}

export function ExerciseInfoSheet({
  exercise: current,
  selected,
  inPlan,
  onToggle,
  onClose,
}: {
  exercise: Exercise;
  selected: boolean;
  inPlan: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('about');

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <LinearGradient pointerEvents="none" colors={['rgba(34,197,94,0.18)', 'rgba(34,197,94,0)']} style={styles.topGlow} />
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zamknij" onPress={onClose} style={styles.headerButton} hitSlop={8}>
            <Text style={styles.headerButtonText}>✕</Text>
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>{current.name}</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.tabs}>
          {([['about', 'O ćwiczeniu'], ['records', 'Rekordy'], ['history', 'Historia']] as const).map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              onPress={() => setTab(key)}
              style={[styles.tab, tab === key && styles.tabActive]}>
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={[styles.body, { paddingBottom: (inPlan ? 30 : 110) + insets.bottom }]} showsVerticalScrollIndicator={false}>
          {tab === 'about' ? <AboutTab exercise={current} /> : null}
          {tab === 'records' ? <RecordsTab exercise={current} /> : null}
          {tab === 'history' ? <HistoryTab exercise={current} /> : null}
        </ScrollView>

        {inPlan ? null : (
          <View style={[styles.footer, { bottom: 18 + insets.bottom }]}>
            <Pressable accessibilityRole="button" onPress={onToggle} style={({ pressed }) => [pressed && styles.pressed]}>
              {selected ? (
                <View style={[styles.footerButton, styles.footerSelected]}>
                  <Text style={styles.footerSelectedText}>✓ ZAZNACZONE – ODZNACZ</Text>
                </View>
              ) : (
                <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.footerButton, styles.lip]}>
                  <Text style={styles.footerText}>ZAZNACZ DO DODANIA</Text>
                </LinearGradient>
              )}
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

function AboutTab({ exercise }: { exercise: Exercise }) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const source = imageSource(exercise.image);
  const assignments = exerciseMuscleMappings[exercise.id] ?? [];
  const roles: MuscleRoles = {};
  for (const assignment of assignments) {
    if (assignment.role === 'primary' || !roles[assignment.muscleId]) roles[assignment.muscleId] = assignment.role;
  }
  const primary = assignments.filter((item) => item.role === 'primary').map((item) => item.muscleId);
  const secondary = assignments.filter((item) => item.role === 'secondary' && !primary.includes(item.muscleId)).map((item) => item.muscleId);
  const equipment = exercise.equipment.split('·').map((item) => item.trim()).filter(Boolean);

  return (
    <View>
      <View style={styles.hero}>
        <ExerciseTechniquePreview
          exerciseId={exercise.id}
          name={exercise.name}
          fallback={source ? (
            <Image source={source} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={styles.heroEmpty}><Dumbbell size={64} /></View>
          )}
        />
        <LinearGradient pointerEvents="none" colors={['rgba(5,7,6,0)', 'rgba(5,7,6,0.85)']} locations={[0.55, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.heroBadges}>
          <Text style={styles.heroBadge}>{exercise.category}</Text>
          {equipment[0] ? <Text style={styles.heroBadge}>{equipment[0]}</Text> : null}
        </View>
      </View>

      {exercise.steps.length > 0 ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: stepsOpen }} onPress={() => setStepsOpen((open) => !open)} style={({ pressed }) => [pressed && styles.pressed]}>
            <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.how, styles.lipSmall]}>
              <Text style={styles.howText}>{stepsOpen ? 'Zwiń' : '💡 Jak wykonać?'}</Text>
            </LinearGradient>
          </Pressable>
          {stepsOpen ? (
            <View style={styles.steps}>
              {exercise.steps.map((step, index) => (
                <View key={step} style={styles.stepRow}>
                  <Text style={styles.stepNumber}>{index + 1}</Text>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Pracujące mięśnie</Text>
        <View style={styles.legend}>
          <View style={[styles.legendDot, { backgroundColor: LIME }]} /><Text style={styles.legendText}>Główne</Text>
          <View style={[styles.legendDot, { backgroundColor: CYAN }]} /><Text style={styles.legendText}>Pomocnicze</Text>
        </View>
      </View>
      {assignments.length > 0 ? (
        <View style={styles.maps}>
          <View style={styles.mapCol}>
            <CustomExerciseBodyMap side="front" roles={roles} width={128} secondaryLook="cyan" />
            <Text style={styles.mapLabel}>PRZÓD</Text>
          </View>
          <View style={styles.mapCol}>
            <CustomExerciseBodyMap side="back" roles={roles} width={128} secondaryLook="cyan" />
            <Text style={styles.mapLabel}>TYŁ</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.empty}>To ćwiczenie nie ma jeszcze przypisanych mięśni.</Text>
      )}

      {primary.length ? <MuscleTiles title="MIĘŚNIE GŁÓWNE" ids={primary} color={LIME} /> : null}
      {secondary.length ? <MuscleTiles title="MIĘŚNIE POMOCNICZE" ids={secondary} color={CYAN} /> : null}

      {equipment.length ? (
        <>
          <Text style={styles.smallTitle}>SPRZĘT</Text>
          <View style={styles.wrap}>
            {equipment.map((item) => <Text key={item} style={styles.chip}>{item}</Text>)}
          </View>
        </>
      ) : null}
    </View>
  );
}

function MuscleTiles({ title, ids, color }: { title: string; ids: MuscleId[]; color: string }) {
  return (
    <>
      <Text style={styles.smallTitle}>{title}</Text>
      <View style={styles.wrap}>
        {ids.map((id) => (
          <View key={id} style={styles.tile}>
            <View style={[styles.tileIcon, { backgroundColor: color === LIME ? 'rgba(163,230,53,0.16)' : 'rgba(40,197,217,0.14)' }]}>
              <View style={[styles.tileDot, { backgroundColor: color }]} />
            </View>
            <Text style={styles.tileText} numberOfLines={2}>{muscleShort(id)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function RecordsTab({ exercise }: { exercise: Exercise }) {
  const { sessions } = useGymApp();
  const records = useMemo(() => getExerciseRecords(sessions, exercise), [exercise, sessions]);
  if (!records.heaviest && !records.mostReps) {
    return <Text style={styles.empty}>Jeszcze nie robiłeś tego ćwiczenia. Rekordy pojawią się po pierwszym treningu.</Text>;
  }
  return (
    <View style={styles.records}>
      <RecordCard label="NAJCIĘŻEJ" value={records.heaviest ? `${formatKg(records.heaviest.weight)} kg × ${records.heaviest.reps}` : '—'} caption={records.heaviest ? formatDate(records.heaviest.completedAt) : 'bez ciężaru'} />
      <RecordCard label="~1 POWT. MAKS." value={records.oneRepMax ? `${formatKg(records.oneRepMax.kg)} kg` : '—'} caption="z najlepszej serii" />
      <RecordCard label="NAJWIĘCEJ POWT." value={records.mostReps ? `${records.mostReps.weight ? `${formatKg(records.mostReps.weight)} kg ` : ''}× ${records.mostReps.reps}` : '—'} caption={records.mostReps ? formatDate(records.mostReps.completedAt) : ''} />
      <RecordCard label="NAJWIĘKSZA OBJĘTOŚĆ" value={records.bestVolume ? `${records.bestVolume.kg.toLocaleString('pl-PL')} kg` : '—'} caption="jeden trening" />
    </View>
  );
}

function RecordCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <View style={styles.record}>
      <Text style={styles.recordLabel}>{label}</Text>
      <Text style={styles.recordValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.recordCaption}>{caption}</Text>
    </View>
  );
}

function HistoryTab({ exercise }: { exercise: Exercise }) {
  const { sessions } = useGymApp();
  const history = useMemo(() => getExerciseHistory(sessions, exercise), [exercise, sessions]);
  if (!history.length) return <Text style={styles.empty}>Brak treningów z tym ćwiczeniem.</Text>;
  return (
    <View>
      {history.map((entry) => (
        <View key={`${entry.sessionId}-${entry.completedAt}`} style={styles.historyRow}>
          <View style={styles.flex}>
            <Text style={styles.historyName} numberOfLines={1}>{entry.sessionName}</Text>
            <Text style={styles.historySets} numberOfLines={1}>{`${entry.sets.length} ${entry.sets.length === 1 ? 'seria' : entry.sets.length < 5 ? 'serie' : 'serii'} · ${formatSets(entry.sets)}`}</Text>
          </View>
          <Text style={styles.historyDate}>{formatDate(entry.completedAt)}</Text>
        </View>
      ))}
    </View>
  );
}

function Dumbbell({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 18 18">
      <Path d="M5 9h8M2.5 5.5h2.5v7H2.5zM13 5.5h2.5v7H13z" stroke={LIME} strokeWidth={1.2} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85, transform: [{ translateY: 2 }] },
  screen: { backgroundColor: '#060806', flex: 1 },
  topGlow: { height: 260, left: 0, position: 'absolute', right: 0, top: 0 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingBottom: 8, paddingHorizontal: 14 },
  headerButton: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 12, borderWidth: 1, height: 36, justifyContent: 'center', width: 36 },
  headerButtonText: { color: SUB, fontSize: 15 },
  headerSpacer: { width: 36 },
  title: { color: TEXT, flex: 1, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  tabs: { backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 4, marginHorizontal: 14, marginTop: 4, padding: 4 },
  tab: { alignItems: 'center', borderRadius: 10, flex: 1, height: 34, justifyContent: 'center' },
  tabActive: { backgroundColor: 'rgba(163,230,53,0.14)', borderColor: 'rgba(163,230,53,0.5)', borderWidth: 1 },
  tabText: { color: SUB, fontSize: 13, fontWeight: '800' },
  tabTextActive: { color: LIME },
  body: { paddingHorizontal: 16, paddingTop: 14 },

  hero: { backgroundColor: '#121612', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 24, borderWidth: 1, height: 190, overflow: 'hidden' },
  heroEmpty: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  heroBadges: { bottom: 12, flexDirection: 'row', gap: 6, left: 12, position: 'absolute' },
  heroBadge: { backgroundColor: 'rgba(0,0,0,0.55)', borderColor: 'rgba(255,255,255,0.14)', borderRadius: 999, borderWidth: 1, color: TEXT, fontSize: 11, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5 },
  how: { alignItems: 'center', borderRadius: 16, height: 50, justifyContent: 'center', marginTop: 12 },
  howText: { color: '#061006', fontSize: 15, fontWeight: '900' },
  lipSmall: Platform.select({ web: { boxShadow: '0 4px 0 #4C8A12' }, default: { borderBottomColor: '#4C8A12', borderBottomWidth: 4 } }) ?? {},
  lip: Platform.select({ web: { boxShadow: '0 5px 0 #4C8A12' }, default: { borderBottomColor: '#4C8A12', borderBottomWidth: 5 } }) ?? {},
  steps: { backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 16, borderWidth: 1, gap: 8, marginTop: 12, padding: 14 },
  stepRow: { flexDirection: 'row', gap: 10 },
  stepNumber: { color: LIME, fontSize: 13, fontWeight: '900', width: 14 },
  stepText: { color: '#D7DDD9', flex: 1, fontSize: 13, lineHeight: 19 },

  sectionHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, marginHorizontal: 2, marginTop: 22 },
  sectionTitle: { color: TEXT, fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
  legend: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  legendDot: { borderRadius: 3, height: 9, marginLeft: 6, width: 9 },
  legendText: { color: SUB, fontSize: 10.5, fontWeight: '700' },
  maps: { backgroundColor: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.06)', borderRadius: 22, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 6, paddingTop: 12 },
  mapCol: { alignItems: 'center' },
  mapLabel: { color: MUTE, fontSize: 9.5, fontWeight: '900', letterSpacing: 1.2, marginTop: 2 },
  smallTitle: { color: SUB, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, marginBottom: 8, marginHorizontal: 2, marginTop: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 15, borderWidth: 1, paddingBottom: 7, paddingHorizontal: 6, paddingTop: 8, width: 84 },
  tileIcon: { alignItems: 'center', borderRadius: 12, height: 38, justifyContent: 'center', marginBottom: 5, width: 38 },
  tileDot: { borderRadius: 6, height: 12, width: 12 },
  tileText: { color: TEXT, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  chip: { backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 999, borderWidth: 1, color: TEXT, fontSize: 12.5, fontWeight: '700', overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 7 },
  empty: { color: SUB, fontSize: 13, lineHeight: 19, paddingVertical: 24, textAlign: 'center' },

  records: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  record: { backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 16, borderWidth: 1, padding: 12, width: '48.5%' },
  recordLabel: { color: MUTE, fontSize: 9.5, fontWeight: '900', letterSpacing: 1.2 },
  recordValue: { color: TEXT, fontSize: 20, fontWeight: '900', marginTop: 4 },
  recordCaption: { color: SUB, fontSize: 11.5 },
  historyRow: { alignItems: 'center', borderBottomColor: 'rgba(255,255,255,0.06)', borderBottomWidth: 1, flexDirection: 'row', gap: 10, paddingHorizontal: 2, paddingVertical: 12 },
  historyName: { color: TEXT, fontSize: 14, fontWeight: '800' },
  historySets: { color: SUB, fontSize: 12, marginTop: 2 },
  historyDate: { color: LIME, fontSize: 13, fontWeight: '800' },

  footer: { left: 16, position: 'absolute', right: 16 },
  footerButton: { alignItems: 'center', borderRadius: 18, height: 56, justifyContent: 'center' },
  footerText: { color: '#061006', fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },
  footerSelected: { backgroundColor: 'rgba(163,230,53,0.12)', borderColor: 'rgba(163,230,53,0.45)', borderWidth: 1 },
  footerSelectedText: { color: LIME, fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },
});

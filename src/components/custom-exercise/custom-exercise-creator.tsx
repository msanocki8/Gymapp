/**
 * Kreator „Stwórz własne ćwiczenie” – wzór: podglad-wlasne-cwiczenie.html.
 * Arkusz od dołu: 1 Nazwa → 2 Mięśnie (pędzel Główne/Pomocnicze + sylwetka przód/tył + lista partii)
 * → 3 Jak to liczyć. Zapis przekazuje ćwiczenie do pickera.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { CustomExerciseBodyMap } from '@/components/custom-exercise/custom-exercise-body-map';
import type { Exercise } from '@/constants/exercise-library';
import { createCustomExercise, useCustomExercises } from '@/lib/custom-exercise-store';
import {
  CUSTOM_EXERCISE_NAME_MAX,
  MUSCLE_GROUPS,
  TRACKING_OPTIONS,
  applyBrush,
  countBySide,
  muscleName,
  muscleShort,
  rolesToLists,
  validateCustomExerciseDraft,
} from '@/lib/custom-exercises';
import type { BodySide, CustomMuscleRole, MuscleRoles, TrackingType } from '@/lib/custom-exercises';
import type { MuscleId } from '@/lib/muscle-volume';

const LIME = '#A3E635';
const GREEN = '#22C55E';
const TEXT = '#F4F7F5';
const SUB = '#9AA59E';
const MUTE = '#5F6A63';
const RED = '#F87171';

export function CustomExerciseCreator({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  /** Ćwiczenie zapisane w Supabase – rodzic dodaje je do budowanego treningu. */
  onCreated: (exercise: Exercise) => void;
}) {
  const { items } = useCustomExercises();
  const [name, setName] = useState('');
  const [roles, setRoles] = useState<MuscleRoles>({});
  const [brush, setBrush] = useState<CustomMuscleRole>('primary');
  const [side, setSide] = useState<BodySide>('front');
  const [tracking, setTracking] = useState<TrackingType>('weight');
  const [listOpen, setListOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const musclesY = useRef(0);

  useEffect(() => () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);

  const takenNames = useMemo(() => items.map((item) => item.name), [items]);
  const errors = validateCustomExerciseDraft({ name, roles }, takenNames);
  const isValid = !errors.name && !errors.muscles;
  const lists = rolesToLists(roles);
  const sides = countBySide(roles);

  const showTip = (text: string) => {
    setTip(text);
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setTip(null), 1500);
  };

  const tapMuscle = (muscleId: MuscleId) => {
    const removed = roles[muscleId] === brush;
    setRoles((current) => applyBrush(current, muscleId, brush));
    showTip(removed
      ? `${muscleName(muscleId)} · odznaczony`
      : `${muscleName(muscleId)} · ${brush === 'primary' ? 'główny' : 'pomocniczy'} ✓`);
  };

  const setRoleFromList = (muscleId: MuscleId, role: CustomMuscleRole) =>
    setRoles((current) => applyBrush(current, muscleId, role));

  const save = async () => {
    setTried(true);
    setServerError(null);
    if (!isValid) {
      scrollRef.current?.scrollTo({ y: errors.name ? 0 : Math.max(0, musclesY.current - 8), animated: true });
      return;
    }
    setSaving(true);
    const result = await createCustomExercise({ name, roles, trackingType: tracking });
    setSaving(false);
    if ('error' in result) {
      setServerError(result.error);
      return;
    }
    onCreated(result.exercise);
  };

  const missing = [errors.name && 'nazwy', errors.muscles && 'mięśnia głównego'].filter(Boolean);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel="Zamknij kreator" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap} pointerEvents="box-none">
        <LinearGradient colors={['rgba(163,230,53,0.55)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.03)']} locations={[0, 0.25, 1]} style={styles.sheetEdge}>
          <LinearGradient colors={['#101310', '#060706']} locations={[0, 0.4]} style={styles.sheet}>
            <View style={styles.grab} />
            <View style={styles.header}>
              <View style={styles.flex}>
                <Text style={styles.kicker}>NOWE ĆWICZENIE</Text>
                <Text style={styles.title}>Stwórz własne</Text>
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Zamknij" style={styles.close} hitSlop={8}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>

            <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {/* 1. Nazwa */}
              <StepTitle no={1} done={!errors.name} title="Nazwa" />
              <View style={[styles.field, tried && errors.name ? styles.fieldError : null]}>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  maxLength={CUSTOM_EXERCISE_NAME_MAX}
                  placeholder="np. Wyciskanie hantli z rotacją"
                  placeholderTextColor={MUTE}
                  selectionColor={LIME}
                  returnKeyType="done"
                  accessibilityLabel="Nazwa ćwiczenia"
                  style={styles.input}
                />
                <Text style={styles.counter}>{`${name.length}/${CUSTOM_EXERCISE_NAME_MAX}`}</Text>
              </View>
              {tried && errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

              {/* 2. Mięśnie */}
              <View onLayout={(event) => { musclesY.current = event.nativeEvent.layout.y; }}>
                <StepTitle
                  no={2}
                  done={!errors.muscles}
                  title="Które mięśnie pracują?"
                  aside={lists.primaryMuscles.length + lists.secondaryMuscles.length
                    ? `${lists.primaryMuscles.length} gł. · ${lists.secondaryMuscles.length} pom.`
                    : 'nic nie wybrano'}
                />
              </View>
              <View style={styles.brush}>
                <BrushButton role="primary" active={brush === 'primary'} onPress={() => setBrush('primary')} />
                <BrushButton role="secondary" active={brush === 'secondary'} onPress={() => setBrush('secondary')} />
              </View>
              <Text style={styles.hint}>
                {brush === 'primary'
                  ? <>Stuknij mięsień na sylwetce – zaznaczy się jako <Text style={styles.hintStrong}>główny</Text>. Stuknij jeszcze raz, żeby odznaczyć.</>
                  : <>Teraz stukaj mięśnie, które <Text style={styles.hintStrong}>pomagają</Text> (liczą się za pół serii), np. triceps przy wyciskaniu.</>}
              </Text>
              {tried && errors.muscles ? <Text style={styles.error}>{errors.muscles}</Text> : null}

              <View style={styles.mapWrap}>
                <CustomExerciseBodyMap side={side} roles={roles} onMusclePress={tapMuscle} />
                <View style={styles.flip}>
                  <SideButton label="PRZÓD" count={sides.front} active={side === 'front'} onPress={() => setSide('front')} />
                  <SideButton label="TYŁ" count={sides.back} active={side === 'back'} onPress={() => setSide('back')} />
                </View>
                {tip ? (
                  <View style={styles.tip} pointerEvents="none">
                    <Text style={styles.tipText}>{tip}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.picked}>
                <PickedRow label="GŁÓWNE" ids={lists.primaryMuscles} role="primary" onRemove={(id) => setRoles((current) => applyBrush(current, id, 'primary'))} />
                <PickedRow label="POMOCNICZE" ids={lists.secondaryMuscles} role="secondary" onRemove={(id) => setRoles((current) => applyBrush(current, id, 'secondary'))} />
              </View>

              <Pressable onPress={() => setListOpen((open) => !open)} style={styles.listButton} accessibilityRole="button" accessibilityState={{ expanded: listOpen }}>
                <Text style={styles.listButtonText}>☰  Wybierz z listy partii</Text>
                <Text style={[styles.listArrow, listOpen && styles.listArrowOpen]}>⌄</Text>
              </Pressable>
              {listOpen ? (
                <View>
                  {MUSCLE_GROUPS.map((group) => (
                    <View key={group.title}>
                      <Text style={styles.group}>{group.title}</Text>
                      {group.muscles.map((muscle, index) => (
                        <View key={muscle.id} style={[styles.muscleRow, index % 2 === 1 && styles.muscleRowAlt]}>
                          <Text style={styles.muscleName} numberOfLines={1}>{muscle.name}</Text>
                          <RoleButton label="Główny" role="primary" active={roles[muscle.id] === 'primary'} onPress={() => setRoleFromList(muscle.id, 'primary')} muscle={muscle.name} />
                          <RoleButton label="Pomoc." role="secondary" active={roles[muscle.id] === 'secondary'} onPress={() => setRoleFromList(muscle.id, 'secondary')} muscle={muscle.name} />
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}

              {/* 3. Typ */}
              <StepTitle no={3} done title="Jak to liczyć?" />
              <View accessibilityRole="radiogroup" style={styles.types}>
                {TRACKING_OPTIONS.map((option) => {
                  const active = tracking === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => setTracking(option.key)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      style={[styles.type, active && styles.typeActive]}>
                      <View style={[styles.typeIcon, active && styles.typeIconActive]}>
                        <TrackingIcon type={option.key} />
                      </View>
                      <Text style={styles.typeLabel}>{option.label}</Text>
                      <Text style={styles.typeExample}>{option.example}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.footer}>
              {serverError ? (
                <Text style={[styles.need, styles.needError]}>{serverError}</Text>
              ) : isValid ? (
                <Text style={[styles.need, styles.needOk]}>Ćwiczenie będzie zaznaczone na liście.</Text>
              ) : (
                <Text style={styles.need}>Brakuje: <Text style={styles.needMissing}>{missing.join(' i ')}</Text></Text>
              )}
              <Pressable
                onPress={save}
                disabled={saving}
                accessibilityRole="button"
                accessibilityState={{ disabled: !isValid || saving }}
                style={({ pressed }) => [styles.ctaShadow, !isValid && styles.ctaOff, pressed && styles.ctaPressed]}>
                <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.cta}>
                  {saving ? <ActivityIndicator color="#061006" /> : <Text style={styles.ctaText}>Zapisz ćwiczenie</Text>}
                  <View pointerEvents="none" style={styles.ctaLip} />
                </LinearGradient>
              </Pressable>
            </View>
          </LinearGradient>
        </LinearGradient>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function StepTitle({ no, title, done, aside }: { no: number; title: string; done: boolean; aside?: string }) {
  return (
    <View style={styles.step}>
      <View style={[styles.stepNo, done && styles.stepNoDone]}>
        <Text style={[styles.stepNoText, done && styles.stepNoTextDone]}>{no}</Text>
      </View>
      <Text style={styles.stepTitle}>{title}</Text>
      {aside ? <Text style={styles.stepAside}>{aside}</Text> : null}
    </View>
  );
}

function BrushButton({ role, active, onPress }: { role: CustomMuscleRole; active: boolean; onPress: () => void }) {
  const primary = role === 'primary';
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: active }} style={[styles.brushButton, active && styles.brushButtonActive]}>
      <View style={[styles.swatch, primary ? styles.swatchPrimary : styles.swatchSecondary]} />
      <View>
        <Text style={[styles.brushLabel, active && styles.brushLabelActive]}>{primary ? 'Główne' : 'Pomocnicze'}</Text>
        <Text style={styles.brushCaption}>{primary ? 'cała seria' : 'pół serii'}</Text>
      </View>
    </Pressable>
  );
}

function SideButton({ label, count, active, onPress }: { label: string; count: number; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${label}, zaznaczone: ${count}`} style={[styles.side, active && styles.sideActive]}>
      <Text style={[styles.sideLabel, active && styles.sideLabelActive]}>{label}</Text>
      <Text style={[styles.sideCount, active && styles.sideCountActive]}>{count || '–'}</Text>
    </Pressable>
  );
}

function PickedRow({ label, ids, role, onRemove }: { label: string; ids: MuscleId[]; role: CustomMuscleRole; onRemove: (id: MuscleId) => void }) {
  return (
    <View style={styles.pickedRow}>
      <Text style={styles.pickedLabel}>{label}</Text>
      <View style={styles.pickedTags}>
        {ids.length ? ids.map((id) => (
          <View key={id} style={[styles.tag, role === 'primary' ? styles.tagPrimary : styles.tagSecondary]}>
            <Text style={[styles.tagText, role === 'secondary' && styles.tagTextSecondary]}>{muscleShort(id)}</Text>
            <Pressable onPress={() => onRemove(id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Usuń ${muscleName(id)}`} style={styles.tagRemove}>
              <Text style={styles.tagRemoveText}>✕</Text>
            </Pressable>
          </View>
        )) : <Text style={styles.none}>—</Text>}
      </View>
    </View>
  );
}

function RoleButton({ label, role, active, onPress, muscle }: { label: string; role: CustomMuscleRole; active: boolean; onPress: () => void; muscle: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      accessibilityLabel={`${muscle}: ${role === 'primary' ? 'główny' : 'pomocniczy'}`}
      style={[styles.roleButton, active && (role === 'primary' ? styles.roleButtonPrimary : styles.roleButtonSecondary)]}>
      <Text style={[styles.roleText, active && (role === 'primary' ? styles.roleTextPrimary : styles.roleTextSecondary)]}>{label}</Text>
    </Pressable>
  );
}

function TrackingIcon({ type }: { type: TrackingType }) {
  const stroke = { stroke: LIME, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={16} height={16} viewBox="0 0 18 18">
      {type === 'weight' ? <Path d="M5 9h8M2.5 5.5h2.5v7H2.5zM13 5.5h2.5v7H13z" {...stroke} /> : null}
      {type === 'bodyweight' ? (
        <>
          <Circle cx={9} cy={3.5} r={2} {...stroke} />
          <Path d="M9 6v6M5 8.5h8M9 12l-3 4.5M9 12l3 4.5" {...stroke} />
        </>
      ) : null}
      {type === 'time' ? (
        <>
          <Circle cx={9} cy={10} r={6.5} {...stroke} />
          <Path d="M9 6.5V10l2.2 1.6M7 1.8h4" {...stroke} />
        </>
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', marginTop: 44 },
  sheetEdge: { borderTopLeftRadius: 30, borderTopRightRadius: 30, flex: 1, paddingHorizontal: 1, paddingTop: 1 },
  sheet: { borderTopLeftRadius: 29, borderTopRightRadius: 29, flex: 1, overflow: 'hidden' },
  grab: { alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 3, height: 5, marginBottom: 2, marginTop: 9, width: 40 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingBottom: 8, paddingHorizontal: 18, paddingTop: 6 },
  kicker: { color: LIME, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: TEXT, fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
  close: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 12, borderWidth: 1, height: 34, justifyContent: 'center', width: 34 },
  closeText: { color: SUB, fontSize: 15 },
  body: { paddingBottom: 16, paddingHorizontal: 18 },

  step: { alignItems: 'center', flexDirection: 'row', gap: 8, marginBottom: 9, marginTop: 18 },
  stepNo: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)', borderRadius: 11, borderWidth: 1, height: 22, justifyContent: 'center', width: 22 },
  stepNoDone: { backgroundColor: LIME, borderColor: LIME },
  stepNoText: { color: SUB, fontSize: 11, fontWeight: '800' },
  stepNoTextDone: { color: '#061006' },
  stepTitle: { color: TEXT, fontSize: 13, fontWeight: '900' },
  stepAside: { color: MUTE, fontSize: 11, fontWeight: '700', marginLeft: 'auto' },

  field: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)', borderRadius: 15, borderWidth: 1, flexDirection: 'row', height: 52, paddingHorizontal: 14 },
  fieldError: { borderColor: RED },
  input: { color: TEXT, flex: 1, fontSize: 15, fontWeight: '600', minWidth: 0, paddingVertical: 0 },
  counter: { color: MUTE, fontSize: 11, marginLeft: 8 },
  error: { color: RED, fontSize: 12, marginHorizontal: 4, marginTop: 7 },

  brush: { backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 15, borderWidth: 1, flexDirection: 'row', gap: 6, padding: 4 },
  brushButton: { alignItems: 'center', borderRadius: 11, flex: 1, flexDirection: 'row', gap: 8, justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 9 },
  brushButtonActive: { backgroundColor: 'rgba(163,230,53,0.13)', borderColor: LIME, borderWidth: 1 },
  swatch: { borderRadius: 5, height: 14, width: 14 },
  swatchPrimary: { backgroundColor: '#B7FF35' },
  swatchSecondary: { backgroundColor: '#2F5A15', borderColor: '#9BCB62', borderStyle: 'dashed', borderWidth: 1.5 },
  brushLabel: { color: SUB, fontSize: 13, fontWeight: '800' },
  brushLabelActive: { color: TEXT },
  brushCaption: { color: MUTE, fontSize: 10, fontWeight: '700' },
  hint: { color: SUB, fontSize: 12, lineHeight: 17, marginHorizontal: 3, marginTop: 9 },
  hintStrong: { color: TEXT, fontWeight: '800' },

  mapWrap: { alignItems: 'center', height: 360, justifyContent: 'center', marginTop: 8 },
  flip: { gap: 6, position: 'absolute', right: 4, top: 8 },
  side: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)', borderRadius: 12, borderWidth: 1, paddingVertical: 6, width: 64 },
  sideActive: { backgroundColor: 'rgba(163,230,53,0.14)', borderColor: LIME },
  sideLabel: { color: SUB, fontSize: 10.5, fontWeight: '900', letterSpacing: 0.8 },
  sideLabelActive: { color: LIME },
  sideCount: { color: MUTE, fontSize: 10, fontWeight: '700' },
  sideCountActive: { color: '#B9F27A' },
  tip: { backgroundColor: 'rgba(10,14,11,0.92)', borderColor: 'rgba(163,230,53,0.45)', borderRadius: 999, borderWidth: 1, bottom: 6, paddingHorizontal: 12, paddingVertical: 7, position: 'absolute' },
  tipText: { color: TEXT, fontSize: 12, fontWeight: '700' },

  picked: { gap: 7, marginTop: 10 },
  pickedRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  pickedLabel: { color: MUTE, fontSize: 10, fontWeight: '900', letterSpacing: 1, paddingTop: 7, width: 84 },
  pickedTags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: { alignItems: 'center', borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 4, paddingLeft: 10, paddingRight: 4, paddingVertical: 4 },
  tagPrimary: { backgroundColor: 'rgba(163,230,53,0.14)', borderColor: LIME },
  tagSecondary: { backgroundColor: 'rgba(163,230,53,0.04)', borderColor: 'rgba(163,230,53,0.45)', borderStyle: 'dashed' },
  tagText: { color: '#E8FFAA', fontSize: 12, fontWeight: '700' },
  tagTextSecondary: { color: '#CFE7C4' },
  tagRemove: { alignItems: 'center', borderRadius: 9, height: 18, justifyContent: 'center', width: 18 },
  tagRemoveText: { color: SUB, fontSize: 10 },
  none: { color: MUTE, fontSize: 12, paddingTop: 6 },

  listButton: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 14, borderWidth: 1, flexDirection: 'row', height: 46, marginTop: 12, paddingHorizontal: 14 },
  listButtonText: { color: '#D7DDD9', flex: 1, fontSize: 13.5, fontWeight: '700' },
  listArrow: { color: LIME, fontSize: 16 },
  listArrowOpen: { transform: [{ rotate: '180deg' }] },
  group: { color: MUTE, fontSize: 9.5, fontWeight: '900', letterSpacing: 1.4, paddingBottom: 5, paddingHorizontal: 4, paddingTop: 12 },
  muscleRow: { alignItems: 'center', borderRadius: 12, flexDirection: 'row', gap: 8, paddingLeft: 10, paddingRight: 4, paddingVertical: 6 },
  muscleRowAlt: { backgroundColor: 'rgba(255,255,255,0.02)' },
  muscleName: { color: TEXT, flex: 1, fontSize: 13.5 },
  roleButton: { borderColor: 'rgba(255,255,255,0.1)', borderRadius: 9, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6 },
  roleButtonPrimary: { backgroundColor: LIME, borderColor: LIME },
  roleButtonSecondary: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: LIME, borderStyle: 'dashed' },
  roleText: { color: SUB, fontSize: 11, fontWeight: '800' },
  roleTextPrimary: { color: '#061006' },
  roleTextSecondary: { color: LIME },

  types: { flexDirection: 'row', gap: 7 },
  type: { backgroundColor: 'rgba(255,255,255,0.035)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 15, borderWidth: 1, flex: 1, paddingHorizontal: 9, paddingVertical: 11 },
  typeActive: { backgroundColor: 'rgba(163,230,53,0.09)', borderColor: LIME },
  typeIcon: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 9, height: 28, justifyContent: 'center', marginBottom: 8, width: 28 },
  typeIconActive: { backgroundColor: 'rgba(163,230,53,0.16)' },
  typeLabel: { color: TEXT, fontSize: 13, fontWeight: '800' },
  typeExample: { color: SUB, fontSize: 11, marginTop: 2 },

  footer: { backgroundColor: '#060706', borderTopColor: 'rgba(255,255,255,0.06)', borderTopWidth: 1, paddingBottom: 28, paddingHorizontal: 18, paddingTop: 10 },
  need: { color: SUB, fontSize: 12, marginBottom: 9, minHeight: 16, textAlign: 'center' },
  needOk: { color: '#B9F27A' },
  needError: { color: RED },
  needMissing: { color: '#FBBF24', fontWeight: '800' },
  ctaShadow: {
    borderRadius: 19,
    ...Platform.select({
      web: { boxShadow: '0 8px 26px rgba(163,230,53,0.28)' },
      default: { elevation: 8, shadowColor: LIME, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 16 },
    }),
  },
  ctaOff: { opacity: 0.45 },
  ctaPressed: { transform: [{ translateY: 2 }] },
  cta: { alignItems: 'center', borderRadius: 19, height: 56, justifyContent: 'center', overflow: 'hidden' },
  ctaText: { color: '#061006', fontSize: 16, fontWeight: '900' },
  ctaLip: { backgroundColor: 'rgba(0,0,0,0.18)', bottom: 0, height: 3, left: 0, position: 'absolute', right: 0 },
});

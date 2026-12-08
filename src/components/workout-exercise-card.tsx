/**
 * Karta ćwiczenia w trwającym treningu – akordeon „Duolingo” w obsydianie z paskiem postępu.
 * Czarne karty (gradient #121412→#060706, ciemna krawędź, czarna „warga”); otwarta i zrobiona karta
 * ma pełną zieloną ramkę z zieloną wargą. Wzór: podglad-trening-duolingo.html. Komponent tylko rysuje i animuje – dane i zapis zostają
 * w workout-session.tsx (setStatuses, exerciseConfigs, openKeypad, toggleSetCompleted, addSet, removeSet).
 *
 * Animacje (skromne, bez celebracji): ✓ wciska się i odbija + 6 drobnych iskier + krótki błysk wiersza,
 * pasek z lewej napełnia się sprężyście, po ostatniej serii karta lekko podskakuje, a kafel numeru
 * obraca się w ✓. Usuwanie serii: wiersz odjeżdża w lewo, potem onRemoveSet (rodzic pokazuje „COFNIJ”).
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const NATIVE = Platform.OS !== 'web';

export const duoColors = {
  card: '#0d100e',
  cardBorder: 'rgba(255,255,255,0.07)',
  lip: '#000000',
  tile: 'rgba(255,255,255,0.045)',
  tileLip: 'rgba(0,0,0,0.6)',
  green: '#7BD420',
  greenLip: '#4C9A0D',
  greenDark: '#3f7a0f',
  text: '#F4F7F5',
  sub: '#9AA59E',
  mute: '#6b756e',
  placeholder: '#4a544d',
} as const;

export type CardSet = { weight: string; reps: string };
export type CardSetStatus = 'pending' | 'completed';

type Props = {
  index: number;
  name: string;
  sets: CardSet[];
  statuses: CardSetStatus[];
  /** Wyniki z poprzedniego treningu – pokazywane na szaro, gdy pole jest puste. */
  previousSets?: (CardSet | undefined)[];
  expanded: boolean;
  /** Tryb „Edytuj” w workout-session (strzałki ↑↓ i ✕ ćwiczenia). */
  editing?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  /** Podpisy kolumn – z trackingLabelsFor (własne ćwiczenia: „Na czas”, „Masa ciała”). Domyślnie KG / POWT. */
  weightLabel?: string | null;
  repsLabel?: string;
  /** Aktywne pole klawiatury w tej karcie (podświetlenie). */
  activeField?: { setIndex: number; field: 'weight' | 'reps' } | null;
  onToggleExpand: () => void;
  onDetails: () => void;
  onOpenKeypad: (setIndex: number, field: 'weight' | 'reps') => void;
  onToggleSet: (setIndex: number) => void;
  onAddSet: () => void;
  onRemoveSet: (setIndex: number) => void;
  onMove?: (direction: -1 | 1) => void;
  onRemoveExercise?: () => void;
};

const CHECK = 'M3 7.2 5.8 10 11 4';

export function WorkoutExerciseCard(props: Props) {
  const { index, name, sets, statuses, expanded, editing, isFirst, isLast } = props;
  const done = statuses.filter((status) => status === 'completed').length;
  const total = Math.max(1, statuses.length);
  const allDone = statuses.length > 0 && done === statuses.length;
  const progress = done / total;

  const [bar] = useState(() => new Animated.Value(progress));
  const [shine] = useState(() => new Animated.Value(0));
  const [cheer] = useState(() => new Animated.Value(0));
  const [flip] = useState(() => new Animated.Value(0));
  const prevDone = useRef(done);
  const prevAll = useRef(allDone);

  useEffect(() => {
    Animated.spring(bar, { toValue: progress, useNativeDriver: false, friction: 6, tension: 80 }).start();
    if (done > prevDone.current) {
      shine.setValue(0);
      Animated.timing(shine, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
    }
    if (allDone && !prevAll.current) {
      cheer.setValue(0);
      flip.setValue(0);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(cheer, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
          Animated.spring(cheer, { toValue: 0, friction: 4, tension: 120, useNativeDriver: NATIVE }),
        ]),
        Animated.timing(flip, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]).start();
    }
    prevDone.current = done;
    prevAll.current = allDone;
  }, [allDone, bar, cheer, done, flip, progress, shine]);

  const highlighted = expanded || allDone;
  const cardScale = cheer.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const cardRotate = cheer.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-0.6deg'] });
  const flipY = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '0deg'] });

  return (
    <Animated.View style={[styles.lip, highlighted && styles.lipActive, { transform: [{ scale: cardScale }, { rotate: cardRotate }] }]}>
      <View style={[styles.card, highlighted && styles.cardActive]}>
        <LinearGradient pointerEvents="none" colors={['#121412', '#060706']} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.sheen} />
        <View style={styles.barTrack} pointerEvents="none">
          <Animated.View style={[styles.barFill, { height: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}>
            <LinearGradient colors={['#8BE02A', '#5FB318']} style={StyleSheet.absoluteFill} />
            <Animated.View
              style={[styles.barShine, {
                opacity: shine.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                transform: [{ translateY: shine.interpolate({ inputRange: [0, 1], outputRange: [120, -140] }) }],
              }]}
            />
          </Animated.View>
        </View>

        <View style={styles.head}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Szczegóły ćwiczenia ${name}`} onPress={props.onDetails} hitSlop={4}>
            <Animated.View style={[styles.num, highlighted && styles.numActive, { transform: [{ perspective: 400 }, { rotateY: flipY }] }]}>
              <Text style={[styles.numText, highlighted && styles.numTextActive]}>{allDone ? '✓' : String(index + 1).padStart(2, '0')}</Text>
            </Animated.View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${name}, ${done} z ${statuses.length} serii, ${expanded ? 'zwiń' : 'rozwiń'}`} onPress={props.onToggleExpand} style={styles.headToggle}>
            <View style={styles.meta}>
              <Text style={styles.name} numberOfLines={2}>{name}</Text>
              <View style={styles.sub}>
                <View style={styles.segs}>
                  {statuses.map((status, setIndex) => (
                    <View key={setIndex} style={[styles.seg, status === 'completed' && styles.segOn]} />
                  ))}
                </View>
                <Text style={styles.subText}>{`${done}/${statuses.length} SERIE`}</Text>
              </View>
            </View>
            {editing ? null : (
              <View style={styles.chev}>
                <Svg width={14} height={14} viewBox="0 0 14 14" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
                  <Path d="M3 5l4 4 4-4" stroke={duoColors.text} strokeWidth={2} fill="none" strokeLinecap="round" />
                </Svg>
              </View>
            )}
          </Pressable>
          {editing ? (
            <View style={styles.editRow}>
              <SmallButton label="↑" accessibilityLabel={`Przenieś ${name} wyżej`} disabled={isFirst} onPress={() => props.onMove?.(-1)} />
              <SmallButton label="↓" accessibilityLabel={`Przenieś ${name} niżej`} disabled={isLast} onPress={() => props.onMove?.(1)} />
              <SmallButton label="✕" danger accessibilityLabel={`Usuń ćwiczenie ${name}`} onPress={() => props.onRemoveExercise?.()} />
            </View>
          ) : null}
        </View>

        {expanded ? (
          <View style={styles.body}>
            <View style={styles.th}>
              <Text numberOfLines={1} style={[styles.thText, styles.colK]}>SERIA</Text>
              {props.weightLabel === null ? null : <Text style={[styles.thText, styles.colV]}>{props.weightLabel === '+KG' ? 'DOCIĄŻENIE' : 'CIĘŻAR'}</Text>}
              {props.weightLabel === null ? null : <View style={styles.colX} />}
              <Text style={[styles.thText, styles.colV]}>{props.repsLabel === 'SEK.' ? 'CZAS' : 'POWT.'}</Text>
              <View style={styles.colDel} />
              <View style={styles.colCk} />
            </View>
            {sets.map((set, setIndex) => (
              <SetRow
                key={`${setIndex}-${sets.length}`}
                setIndex={setIndex}
                set={set}
                previous={props.previousSets?.[setIndex]}
                completed={statuses[setIndex] === 'completed'}
                canDelete={sets.length > 1}
                timed={props.weightLabel === null}
                repsUnit={props.repsLabel === 'SEK.' ? 's' : 'powt.'}
                activeField={props.activeField?.setIndex === setIndex ? props.activeField.field : null}
                onOpenKeypad={(field) => props.onOpenKeypad(setIndex, field)}
                onToggle={() => props.onToggleSet(setIndex)}
                onRemove={() => props.onRemoveSet(setIndex)}
              />
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel={`Dodaj serię do ${name}`} onPress={props.onAddSet} style={({ pressed }) => [styles.addSet, pressed && styles.pressedDown]}>
              <Text style={styles.addSetText}>＋ DODAJ SERIĘ</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

function SetRow({ setIndex, set, previous, completed, canDelete, timed, repsUnit, activeField, onOpenKeypad, onToggle, onRemove }: {
  setIndex: number;
  set: CardSet;
  previous?: CardSet;
  completed: boolean;
  canDelete: boolean;
  timed: boolean;
  repsUnit: string;
  activeField: 'weight' | 'reps' | null;
  onOpenKeypad: (field: 'weight' | 'reps') => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const [press] = useState(() => new Animated.Value(1));
  const [flash] = useState(() => new Animated.Value(0));
  const [slide] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const [burst, setBurst] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const removeRef = useRef(onRemove);

  useEffect(() => {
    removeRef.current = onRemove;
  }, [onRemove]);

  useEffect(() => () => slide.stopAnimation(), [slide]);

  function toggle() {
    if (!completed) {
      press.setValue(0.88);
      Animated.spring(press, { toValue: 1, friction: 3, tension: 160, useNativeDriver: NATIVE }).start();
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 600, useNativeDriver: NATIVE }).start();
      setBurst((value) => value + 1);
    }
    onToggle();
  }

  const remove = () => {
    if (deletingRef.current) return;
    if (!canDelete) {
      Animated.sequence([
        Animated.timing(shake, { toValue: -6, duration: 60, useNativeDriver: NATIVE }),
        Animated.timing(shake, { toValue: 6, duration: 60, useNativeDriver: NATIVE }),
        Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: NATIVE }),
      ]).start();
      return;
    }
    deletingRef.current = true;
    setDeleting(true);
    Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => {
      if (finished) removeRef.current();
    });
  };

  return (
    <Animated.View
      pointerEvents={deleting ? 'none' : 'auto'}
      style={[styles.row, {
        opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ translateX: Animated.add(shake, slide.interpolate({ inputRange: [0, 1], outputRange: [0, -360] })) }],
      }]}>
      <Animated.View pointerEvents="none" style={[styles.rowFlash, { opacity: flash }]} />
      <View style={styles.colK}>
        <View style={styles.setNo}><Text style={styles.setNoText}>{setIndex + 1}</Text></View>
      </View>
      {timed ? null : (
        <>
          <Value value={set.weight} placeholder={previous?.weight} unit="kg" active={activeField === 'weight'} completed={completed} label={`Seria ${setIndex + 1}, ciężar`} onPress={() => onOpenKeypad('weight')} />
          <Text style={[styles.colX, styles.times]}>×</Text>
        </>
      )}
      <Value value={set.reps} placeholder={previous?.reps} unit={repsUnit} active={activeField === 'reps'} completed={completed} label={`Seria ${setIndex + 1}, ${timed ? 'czas' : 'powtórzenia'}`} onPress={() => onOpenKeypad('reps')} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Usuń serię ${setIndex + 1}`} onPress={remove} hitSlop={6} style={({ pressed }) => [styles.colDel, styles.del, pressed && styles.delPressed]}>
        <Svg width={15} height={15} viewBox="0 0 24 24">
          <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="#6b756e" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      <View style={styles.colCk}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: completed }} accessibilityLabel={`Seria ${setIndex + 1}: ${completed ? 'wykonana' : 'niewykonana'}`} onPress={toggle} hitSlop={4}>
          <Animated.View style={[styles.ck, completed && styles.ckOn, { transform: [{ scale: press }] }]}>
            <Svg width={15} height={15} viewBox="0 0 14 14">
              <Path d={CHECK} stroke={completed ? '#082006' : '#4b544e'} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </Pressable>
        {burst > 0 ? <Sparks key={burst} /> : null}
      </View>
    </Animated.View>
  );
}

function Value({ value, placeholder, unit, active, completed, label, onPress }: {
  value: string;
  placeholder?: string;
  unit: string;
  active: boolean;
  completed: boolean;
  label: string;
  onPress: () => void;
}) {
  const empty = value === '';
  const shown = empty ? (placeholder || '—') : value;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${empty ? 'nieustawione' : `${value} ${unit}`}`} onPress={onPress} style={styles.colV}>
      <View style={[styles.val, completed && styles.valDone, active && styles.valActive]}>
        <Text style={[styles.valText, empty && styles.valPlaceholder]}>{shown.replace('.', ',')}</Text>
        {shown !== '—' ? <Text style={styles.valUnit}>{unit}</Text> : null}
      </View>
    </Pressable>
  );
}

/** 6 drobnych zielonych iskier z przycisku ✓ (znikają po ~0,6 s). */
function Sparks() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [t]);
  return (
    <View pointerEvents="none" style={styles.sparks}>
      {Array.from({ length: 6 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 6;
        const dist = 18 + (i % 2) * 6;
        return (
          <Animated.View
            key={i}
            style={[styles.spark, {
              backgroundColor: i % 2 ? '#A3E635' : duoColors.green,
              opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.8, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] }) },
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * dist] }) },
                { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
              ],
            }]}
          />
        );
      })}
    </View>
  );
}

function SmallButton({ label, accessibilityLabel, disabled, danger, onPress }: { label: string; accessibilityLabel: string; disabled?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} onPress={onPress} hitSlop={4} style={[styles.small, disabled && styles.smallDisabled]}>
      <Text style={[styles.smallText, danger && styles.smallDanger]}>{label}</Text>
    </Pressable>
  );
}

/** Pasek „Usunięto serię N · COFNIJ” – rodzic trzyma usuniętą serię i woła onUndo. */
export function SetUndoToast({ text, visible, onUndo, bottom = 26 }: { text: string; visible: boolean; onUndo: () => void; bottom?: number }) {
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(shown, { toValue: visible ? 1 : 0, friction: 7, tension: 90, useNativeDriver: NATIVE }).start();
  }, [shown, visible]);
  return (
    <Animated.View
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.toastLip, { bottom, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [130, 0] }) }] }]}>
      <View style={styles.toast}>
        <Text accessibilityLiveRegion="polite" style={styles.toastText} numberOfLines={1}>{text}</Text>
        <Pressable accessibilityRole="button" disabled={!visible} onPress={onUndo} style={({ pressed }) => [styles.toastButtonLip, pressed && styles.pressedDown]}>
          <View style={styles.toastButton}><Text style={styles.toastButtonText}>COFNIJ</Text></View>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressedDown: { transform: [{ translateY: 2 }] },
  lip: { backgroundColor: duoColors.lip, borderRadius: 22, paddingBottom: 5 },
  lipActive: { backgroundColor: duoColors.greenDark },
  card: { backgroundColor: duoColors.card, borderColor: duoColors.cardBorder, borderRadius: 22, borderWidth: 2, overflow: 'hidden', paddingLeft: 12 },
  cardActive: { borderColor: duoColors.green },

  sheen: { backgroundColor: 'rgba(255,255,255,0.07)', height: 1, left: 16, position: 'absolute', right: 16, top: 0 },

  barTrack: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 5, bottom: 14, left: 10, overflow: 'hidden', position: 'absolute', top: 14, width: 9 },
  barFill: { borderRadius: 5, bottom: 0, left: 0, overflow: 'hidden', position: 'absolute', right: 0 },
  barShine: { backgroundColor: 'rgba(190,242,100,0.55)', bottom: 0, height: 30, left: 0, position: 'absolute', right: 0 },

  head: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingBottom: 13, paddingLeft: 16, paddingRight: 13, paddingTop: 13 },
  num: { alignItems: 'center', backgroundColor: duoColors.tile, borderBottomColor: duoColors.tileLip, borderBottomWidth: 3, borderRadius: 13, height: 42, justifyContent: 'center', width: 42 },
  numActive: { backgroundColor: duoColors.green, borderBottomColor: duoColors.greenLip },
  numText: { color: '#CFD7D1', fontSize: 15, fontWeight: '900' },
  numTextActive: { color: '#082006' },
  headToggle: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 12, minWidth: 0 },
  meta: { flex: 1, minWidth: 0 },
  name: { color: duoColors.text, fontSize: 15, fontWeight: '900', lineHeight: 19 },
  sub: { alignItems: 'center', flexDirection: 'row', gap: 7, marginTop: 5 },
  segs: { flexDirection: 'row', flexShrink: 1, gap: 3, minWidth: 0 },
  seg: { backgroundColor: duoColors.cardBorder, borderRadius: 3, flexShrink: 1, height: 6, width: 18 },
  segOn: { backgroundColor: duoColors.green },
  subText: { color: duoColors.sub, fontSize: 10.5, fontWeight: '900', letterSpacing: 0.6 },
  chev: { alignItems: 'center', backgroundColor: duoColors.tile, borderBottomColor: duoColors.tileLip, borderBottomWidth: 3, borderRadius: 11, height: 34, justifyContent: 'center', width: 34 },
  editRow: { flexDirection: 'row', gap: 4 },
  small: { alignItems: 'center', backgroundColor: duoColors.tile, borderRadius: 9, height: 30, justifyContent: 'center', width: 30 },
  smallDisabled: { opacity: 0.3 },
  smallText: { color: '#CFD7D1', fontSize: 13, fontWeight: '900' },
  smallDanger: { color: '#FCA5A5' },

  body: { paddingBottom: 14, paddingLeft: 16, paddingRight: 13 },
  th: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingBottom: 6 },
  thText: { color: duoColors.mute, fontSize: 9, fontWeight: '900', letterSpacing: 1.1, textAlign: 'center' },
  colK: { alignItems: 'center', width: 36 },
  colV: { flex: 1, minWidth: 0 },
  colX: { width: 12 },
  colDel: { width: 30 },
  colCk: { alignItems: 'center', justifyContent: 'center', width: 40 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 6, marginBottom: 7 },
  rowFlash: { backgroundColor: 'rgba(123,212,32,0.28)', borderRadius: 14, bottom: -2, left: -4, position: 'absolute', right: -4, top: -2 },
  setNo: { alignItems: 'center', backgroundColor: duoColors.tile, borderRadius: 9, height: 28, justifyContent: 'center', width: 28 },
  setNoText: { color: '#CFD7D1', fontSize: 12, fontWeight: '900' },
  times: { color: duoColors.mute, fontWeight: '800', textAlign: 'center' },
  val: { alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.35)', borderBottomColor: duoColors.lip, borderBottomWidth: 5, borderColor: duoColors.cardBorder, borderRadius: 13, borderWidth: 2, height: 50, justifyContent: 'center' },
  valDone: { borderColor: duoColors.greenDark },
  valActive: { backgroundColor: 'rgba(163,230,53,0.10)', borderColor: '#A3E635' },
  valText: { color: duoColors.text, fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '900' },
  valPlaceholder: { color: duoColors.placeholder },
  valUnit: { color: duoColors.mute, fontSize: 9.5, fontWeight: '700' },
  del: { alignItems: 'center', borderRadius: 10, height: 30, justifyContent: 'center' },
  delPressed: { backgroundColor: 'rgba(248,113,113,0.12)' },
  ck: { alignItems: 'center', backgroundColor: duoColors.tile, borderBottomColor: duoColors.lip, borderBottomWidth: 4, borderColor: duoColors.cardBorder, borderRadius: 12, borderWidth: 2, height: 42, justifyContent: 'center', width: 40 },
  ckOn: { backgroundColor: duoColors.green, borderBottomColor: duoColors.greenLip, borderColor: duoColors.green },
  sparks: { height: 0, left: 20, position: 'absolute', top: 21, width: 0 },
  spark: { borderRadius: 2, height: 6, left: -3, position: 'absolute', top: -3, width: 6 },
  addSet: { alignItems: 'center', backgroundColor: duoColors.tile, borderBottomColor: duoColors.lip, borderBottomWidth: 3, borderRadius: 13, height: 44, justifyContent: 'center', marginTop: 2 },
  addSetText: { color: duoColors.green, fontSize: 12.5, fontWeight: '900', letterSpacing: 0.6 },

  toastLip: { backgroundColor: duoColors.lip, borderRadius: 16, left: 14, paddingBottom: 5, position: 'absolute', right: 14, zIndex: 40 },
  toast: { alignItems: 'center', backgroundColor: '#0b0e0c', borderColor: duoColors.cardBorder, borderRadius: 16, borderWidth: 2, flexDirection: 'row', gap: 10, paddingBottom: 9, paddingLeft: 16, paddingRight: 10, paddingTop: 9 },
  toastText: { color: duoColors.text, flex: 1, fontSize: 13.5, fontWeight: '800' },
  toastButtonLip: { backgroundColor: duoColors.greenLip, borderRadius: 11, paddingBottom: 3 },
  toastButton: { alignItems: 'center', backgroundColor: duoColors.green, borderRadius: 11, height: 36, justifyContent: 'center', paddingHorizontal: 14 },
  toastButtonText: { color: '#082006', fontSize: 12.5, fontWeight: '900', letterSpacing: 0.6 },
});

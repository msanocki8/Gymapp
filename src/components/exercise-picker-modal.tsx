/**
 * „Dodaj ćwiczenia” – wzór: podglad-dodawanie-cwiczen-film.html (mechanika jak na filmie osoby).
 * Stuknięcie wiersza zaznacza ćwiczenie (podświetlenie na całą szerokość), na dole wyjeżdża
 * „DODAJ N ĆWICZENIA”, który woła onSelect po kolei dla każdego zaznaczonego. Małe „i” otwiera
 * kartę ćwiczenia (ExerciseInfoSheet) bez gubienia zaznaczenia. „＋” w nagłówku = własne ćwiczenie.
 * Rodzice (create-workout.tsx, workout-session.tsx) się nie zmieniają.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { CustomExerciseCreator } from '@/components/custom-exercise/custom-exercise-creator';
import { ExerciseInfoSheet } from '@/components/exercise-info-sheet';
import { workoutColors } from '@/components/workout-ui';
import { Exercise, ExerciseCategory, exerciseCategories, exerciseLibrary } from '@/constants/exercise-library';
import { useCustomExercises } from '@/lib/custom-exercise-store';
import { isCustomExerciseId, toLibraryExercise } from '@/lib/custom-exercises';
import type { Database } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

type ExercisePickerModalProps = {
  /** Ćwiczenia, które już są w planie/treningu – przygaszone z „W PLANIE”, nie da się ich zaznaczyć drugi raz. */
  selectedExerciseIds: string[];
  recentExerciseIds: string[];
  /** Ćwiczenia tylko z tej sesji (stary mechanizm) – własne z Supabase przychodzą z useCustomExercises. */
  customExercises?: Exercise[];
  onClose: () => void;
  /** Wołane po kolei dla każdego zaznaczonego ćwiczenia po „DODAJ N ĆWICZENIA”. */
  onSelect: (exercise: Exercise) => void;
  /** Nieużywane – zostawione, żeby nie zmieniać ekranów, które go podają. */
  onAddCustomExercise?: (exercise: Exercise) => void;
  /** Nieużywane – szczegóły otwiera teraz sama biblioteka („i” → ExerciseInfoSheet). */
  onShowDetails?: (exercise: Exercise) => void;
};

type Filter = { kind: 'part' | 'equipment'; value: string } | null;
type Section = { key: string; title: string; color?: string; data: Exercise[] };

const LIME = '#A3E635';
const GREEN = '#22C55E';
const SUB = '#9AA59E';

const CATEGORY_COLORS: Record<ExerciseCategory, string> = {
  Klatka: '#A3E635',
  Plecy: '#4ADE80',
  Nogi: '#2F7D46',
  Barki: '#BEF264',
  Ramiona: '#86EFAC',
  Core: '#65A30D',
};

const EMPTY_EXERCISES: Exercise[] = [];
const EQUIPMENT = ['Sztanga', 'Hantle', 'Wyciąg', 'Maszyna', 'Masa ciała'];
type ExerciseCatalogRow = Database['public']['Tables']['exercise_catalog']['Row'];

function mapCatalogExercise(row: ExerciseCatalogRow): Exercise {
  const category = exerciseCategories.find((item) => item === row.category);
  if (!category) throw new Error(`Nieznana partia mięśniowa w katalogu: ${row.category}.`);

  const bundledExercise = exerciseLibrary.find((exercise) => exercise.id === row.id);
  const categoryImage = exerciseLibrary.find((exercise) => exercise.category === category)?.image;
  const image = row.image_ref.startsWith('http')
    ? row.image_ref
    : bundledExercise?.image ?? categoryImage;
  if (image === undefined) throw new Error(`Brak ilustracji dla ćwiczenia „${row.name}”.`);

  return {
    id: row.id,
    name: row.name,
    category,
    equipment: row.equipment,
    level: row.level,
    image,
    description: row.description,
    steps: row.steps,
    primaryMuscles: row.primary_muscles,
    secondaryMuscles: row.secondary_muscles,
  };
}

function matchesEquipment(exercise: Exercise, equipment: string) {
  const value = exercise.equipment.toLocaleLowerCase('pl-PL');
  if (equipment === 'Masa ciała') return value.includes('masa ciała') || value.includes('drążek') || value.includes('poręcze');
  if (equipment === 'Wyciąg') return value.includes('wyciąg');
  if (equipment === 'Maszyna') return value.includes('maszyna') || value.includes('suwnica');
  return value.includes(equipment.toLocaleLowerCase('pl-PL'));
}

function imageSource(image: Exercise['image']): ImageSourcePropType | null {
  if (typeof image === 'number') return image;
  if (typeof image === 'string' && image.startsWith('http')) return { uri: image };
  return null;
}

function exercisesLabel(count: number) {
  if (count === 1) return 'ĆWICZENIE';
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'ĆWICZENIA' : 'ĆWICZEŃ';
}

export function ExercisePickerModal({
  selectedExerciseIds,
  recentExerciseIds,
  customExercises = EMPTY_EXERCISES,
  onClose,
  onSelect,
}: ExercisePickerModalProps) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(null);
  const [openFilter, setOpenFilter] = useState<'part' | 'equipment' | null>(null);
  const [sortAZ, setSortAZ] = useState(false);
  const [picked, setPicked] = useState<Exercise[]>([]);
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [isCreatorVisible, setCreatorVisible] = useState(false);
  const [catalogExercises, setCatalogExercises] = useState<Exercise[]>([]);
  const [isCatalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const { items: savedCustomItems } = useCustomExercises();
  const savedCustomExercises = useMemo(() => savedCustomItems.map(toLibraryExercise), [savedCustomItems]);

  useEffect(() => {
    let isMounted = true;
    async function loadCatalog() {
      try {
        const { data, error } = await requireSupabase().from('exercise_catalog').select('*').order('name');
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) throw new Error('Katalog ćwiczeń w Supabase jest pusty.');
        if (isMounted) {
          setCatalogExercises(data.map(mapCatalogExercise));
          setCatalogError(null);
        }
      } catch (error) {
        if (isMounted) setCatalogError(error instanceof Error ? error.message : 'Nieznany błąd pobierania katalogu.');
      } finally {
        if (isMounted) setCatalogLoading(false);
      }
    }
    void loadCatalog();
    return () => {
      isMounted = false;
    };
  }, []);

  const allExercises = useMemo(() => {
    const unique = new Map<string, Exercise>();
    for (const exercise of [...savedCustomExercises, ...customExercises, ...exerciseLibrary.filter((exercise) => !isCustomExerciseId(exercise.id))]) {
      if (!unique.has(exercise.id)) unique.set(exercise.id, exercise);
    }
    for (const exercise of catalogExercises) {
      if (!isCustomExerciseId(exercise.id)) unique.set(exercise.id, exercise);
    }
    return [...unique.values()];
  }, [catalogExercises, customExercises, savedCustomExercises]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pl-PL');
    return allExercises.filter((exercise) => {
      const matchesQuery = !normalized || [
        exercise.name,
        exercise.category,
        exercise.equipment,
        ...(exercise.primaryMuscles ?? []),
        ...(exercise.secondaryMuscles ?? []),
      ].some((value) => value.toLocaleLowerCase('pl-PL').includes(normalized));
      const matchesFilter = !filter || (filter.kind === 'part'
        ? exercise.category === filter.value
        : matchesEquipment(exercise, filter.value));
      return matchesQuery && matchesFilter;
    });
  }, [allExercises, filter, query]);

  const sections = useMemo<Section[]>(() => {
    const result: Section[] = [];
    const recent = !query.trim() && !filter
      ? recentExerciseIds.map((id) => allExercises.find((exercise) => exercise.id === id)).filter((exercise): exercise is Exercise => Boolean(exercise)).slice(0, 6)
      : [];
    if (recent.length) result.push({ key: 'recent', title: 'OSTATNIO UŻYWANE', color: LIME, data: recent });
    const custom = visible.filter((exercise) => isCustomExerciseId(exercise.id));
    if (custom.length) result.push({ key: 'custom', title: 'TWOJE ĆWICZENIA', color: LIME, data: custom });
    const standard = visible.filter((exercise) => !isCustomExerciseId(exercise.id));

    if (sortAZ) {
      const sorted = [...standard].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      for (const exercise of sorted) {
        const letter = exercise.name[0]?.toLocaleUpperCase('pl-PL') ?? '#';
        const last = result[result.length - 1];
        if (last?.key === `letter-${letter}`) last.data.push(exercise);
        else result.push({ key: `letter-${letter}`, title: letter, data: [exercise] });
      }
    } else {
      for (const category of exerciseCategories) {
        const data = standard.filter((exercise) => exercise.category === category);
        if (data.length) result.push({ key: category, title: category.toLocaleUpperCase('pl-PL'), color: CATEGORY_COLORS[category], data });
      }
    }
    return result;
  }, [allExercises, filter, query, recentExerciseIds, sortAZ, visible]);

  const pickedIds = useMemo(() => new Set(picked.map((exercise) => exercise.id)), [picked]);
  const inPlan = (exercise: Exercise) => selectedExerciseIds.includes(exercise.id);

  function toggle(exercise: Exercise) {
    if (inPlan(exercise)) return;
    setPicked((current) => current.some((item) => item.id === exercise.id)
      ? current.filter((item) => item.id !== exercise.id)
      : [...current, exercise]);
  }

  function confirm() {
    const toAdd = picked.filter((exercise) => !inPlan(exercise));
    setPicked([]);
    if (toAdd.length === 0) {
      onClose();
      return;
    }
    toAdd.forEach((exercise) => onSelect(exercise));
  }

  const filterLabel = (kind: 'part' | 'equipment') => {
    const base = kind === 'part' ? 'Partia' : 'Sprzęt';
    return filter?.kind === kind ? filter.value : base;
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Wróć" onPress={onClose} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Dodaj ćwiczenia</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Stwórz własne ćwiczenie" onPress={() => setCreatorVisible(true)} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Text style={styles.plus}>＋</Text>
        </Pressable>
      </View>

      <View style={styles.search}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          accessibilityLabel="Szukaj ćwiczeń"
          value={query}
          onChangeText={setQuery}
          placeholder="Szukaj ćwiczenia"
          placeholderTextColor={SUB}
          selectionColor={LIME}
          returnKeyType="search"
          style={styles.searchInput}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Wyczyść wyszukiwanie" onPress={() => setQuery('')} hitSlop={8}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filters}>
        {(['equipment', 'part'] as const).map((kind) => {
          const active = filter?.kind === kind || openFilter === kind;
          return (
            <View key={kind} style={[styles.filterButton, active && styles.filterButtonActive]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: openFilter === kind }}
                onPress={() => setOpenFilter((current) => (current === kind ? null : kind))}
                style={styles.filterToggle}>
                <Text style={[styles.filterText, active && styles.filterTextActive]} numberOfLines={1}>{filterLabel(kind)}</Text>
                {filter?.kind !== kind ? (
                  <Text style={[styles.filterChevron, active && styles.filterTextActive]}>⌄</Text>
                ) : null}
              </Pressable>
              {filter?.kind === kind ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Wyczyść filtr" onPress={() => setFilter(null)} hitSlop={8}>
                  <Text style={styles.filterClear}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sortAZ ? 'Grupuj po partiach' : 'Sortuj alfabetycznie'}
          onPress={() => setSortAZ((value) => !value)}
          style={[styles.filterButton, styles.sortButton, sortAZ && styles.filterButtonActive]}>
          <Text style={[styles.filterText, sortAZ && styles.filterTextActive]}>{sortAZ ? 'A–Z' : '⇅'}</Text>
        </Pressable>
      </View>

      {openFilter ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chips}>
          {(openFilter === 'part' ? exerciseCategories : EQUIPMENT).map((value) => {
            const active = filter?.kind === openFilter && filter.value === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setFilter(active ? null : { kind: openFilter, value });
                  setOpenFilter(null);
                }}
                style={[styles.chip, active && styles.chipActive]}>
                {openFilter === 'part' ? <View style={[styles.chipDot, { backgroundColor: CATEGORY_COLORS[value as ExerciseCategory] }]} /> : null}
                <Text style={[styles.chipText, active && styles.filterTextActive]}>{value}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {isCatalogLoading ? <Text style={styles.catalogWarning}>Pobieranie katalogu z Supabase?</Text> : null}

      {catalogError ? (
        <Text accessibilityRole="alert" style={styles.catalogWarning}>Katalog online niedostępny – pokazuję ćwiczenia zapisane w aplikacji.</Text>
      ) : null}

      <SectionList
        sections={sections}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        initialNumToRender={14}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            {section.color ? <View style={[styles.sectionDot, { backgroundColor: section.color }]} /> : null}
            <Text style={styles.sectionTitle}>{section.title}</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <ExerciseRow
            exercise={item}
            picked={pickedIds.has(item.id)}
            inPlan={inPlan(item)}
            onPress={() => toggle(item)}
            onInfo={() => setInfoExercise(item)}
          />
        )}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nic nie znaleziono</Text>
            <Text style={styles.emptyText}>Spróbuj innej nazwy albo stwórz własne ćwiczenie (＋ u góry).</Text>
          </View>
        )}
      />

      <AddBar count={picked.length} bottom={18 + insets.bottom} onPress={confirm} />

      {infoExercise ? (
        <ExerciseInfoSheet
          key={infoExercise.id}
          exercise={infoExercise}
          selected={pickedIds.has(infoExercise.id)}
          inPlan={inPlan(infoExercise)}
          onToggle={() => toggle(infoExercise)}
          onClose={() => setInfoExercise(null)}
        />
      ) : null}

      <CustomExerciseCreator
        visible={isCreatorVisible}
        onClose={() => setCreatorVisible(false)}
        onCreated={(exercise) => {
          setCreatorVisible(false);
          setQuery('');
          setFilter(null);
          setPicked((current) => (current.some((item) => item.id === exercise.id) ? current : [...current, exercise]));
        }}
      />
    </View>
  );
}

function ExerciseRow({ exercise, picked, inPlan, onPress, onInfo }: {
  exercise: Exercise;
  picked: boolean;
  inPlan: boolean;
  onPress: () => void;
  onInfo: () => void;
}) {
  const source = imageSource(exercise.image);
  const muscle = exercise.primaryMuscles?.[0] ?? exercise.category;
  return (
    <View style={[styles.row, picked && styles.rowPicked, inPlan && styles.rowInPlan]}>
      {picked ? <View style={styles.rowBar} /> : null}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: picked || inPlan, disabled: inPlan }}
        accessibilityLabel={`${exercise.name}${inPlan ? ', już w planie' : ''}`}
        disabled={inPlan}
        onPress={onPress}
        style={({ pressed }) => [styles.rowSelect, pressed && !picked && styles.rowPressed]}>
        <View style={[styles.avatarRing, picked && styles.avatarRingOn]}>
          <View style={styles.avatar}>
            {source ? <Image source={source} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Dumbbell />}
          </View>
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowName, picked && styles.rowNamePicked]} numberOfLines={2}>
            {exercise.name}
          </Text>
          <View style={styles.rowMetaLine}>
            <Text style={styles.rowMeta} numberOfLines={1}>{muscle}</Text>
            {inPlan ? <Text style={styles.tag}>W PLANIE</Text> : null}
            {!inPlan && isCustomExerciseId(exercise.id) ? <Text style={styles.tag}>WŁASNE</Text> : null}
          </View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Informacje: ${exercise.name}`} onPress={onInfo} hitSlop={10} style={styles.info}>
        <View style={styles.infoDot}>
          <Text style={styles.infoText}>i</Text>
        </View>
      </Pressable>
    </View>
  );
}

function AddBar({ count, bottom, onPress }: { count: number; bottom: number; onPress: () => void }) {
  const [shown] = useState(() => new Animated.Value(0));
  const [bump] = useState(() => new Animated.Value(1));
  const [lastCount, setLastCount] = useState(count);
  const visible = count > 0;
  if (visible && lastCount !== count) setLastCount(count);

  useEffect(() => {
    Animated.timing(shown, {
      toValue: visible ? 1 : 0,
      duration: 380,
      easing: Easing.bezier(0.32, 0.72, 0, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    if (visible) {
      bump.setValue(1.35);
      Animated.spring(bump, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 18, bounciness: 10 }).start();
    }
  }, [bump, count, shown, visible]);

  const shownCount = visible ? count : lastCount;
  return (
    <Animated.View
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.addWrap, { bottom, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [130, 0] }) }] }]}>
      <Pressable disabled={!visible} accessibilityRole="button" accessibilityLabel={`Dodaj ${shownCount} ${exercisesLabel(shownCount).toLowerCase()}`} onPress={onPress} style={({ pressed }) => [pressed && styles.addPressed]}>
        <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.addButton, styles.addLip]}>
          <View style={styles.addContent}>
            <Text style={styles.addText}>DODAJ </Text>
            <Animated.Text style={[styles.addText, { transform: [{ scale: bump }] }]}>{shownCount}</Animated.Text>
            <Text style={styles.addText}>{` ${exercisesLabel(shownCount)}`}</Text>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

function Dumbbell() {
  return (
    <Svg width={22} height={22} viewBox="0 0 18 18">
      <Path d="M5 9h8M2.5 5.5h2.5v7H2.5zM13 5.5h2.5v7H13z" stroke={LIME} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: workoutColors.background, flex: 1 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },

  header: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingBottom: 8, paddingHorizontal: 16, paddingTop: 8 },
  iconButton: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 13, borderWidth: 1, height: 38, justifyContent: 'center', width: 38 },
  backArrow: { color: LIME, fontSize: 26, lineHeight: 30, marginTop: -2 },
  plus: { color: LIME, fontSize: 20, fontWeight: '700' },
  title: { color: workoutColors.text, flex: 1, fontSize: 17, fontWeight: '900', textAlign: 'center' },

  search: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 9, height: 44, marginHorizontal: 16, marginTop: 4, paddingHorizontal: 13 },
  searchIcon: { color: SUB, fontSize: 17 },
  searchInput: { color: workoutColors.text, flex: 1, fontSize: 14, height: 42, minWidth: 0, paddingVertical: 0 },
  clear: { color: SUB, fontSize: 15 },

  filters: { flexDirection: 'row', gap: 7, marginBottom: 4, marginHorizontal: 16, marginTop: 9 },
  filterButton: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 12, borderWidth: 1, flex: 1, flexDirection: 'row', gap: 6, height: 38, justifyContent: 'center', paddingHorizontal: 10 },
  filterToggle: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 6, height: '100%', justifyContent: 'center', minWidth: 0 },
  filterButtonActive: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: 'rgba(163,230,53,0.5)' },
  sortButton: { flex: 0, width: 48 },
  filterText: { color: '#CFD7D1', flexShrink: 1, fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: LIME },
  filterChevron: { color: SUB, fontSize: 13 },
  filterClear: { color: LIME, fontSize: 12, fontWeight: '900' },
  chipScroll: { flexGrow: 0, marginTop: 5 },
  chips: { gap: 6, paddingHorizontal: 16, paddingVertical: 3 },
  chip: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: LIME },
  chipDot: { borderRadius: 4, height: 7, width: 7 },
  chipText: { color: '#CFD7D1', fontSize: 12.5, fontWeight: '700' },
  catalogWarning: { color: '#FFD18A', fontSize: 11, marginHorizontal: 16, marginTop: 6 },

  sectionHeader: { alignItems: 'center', backgroundColor: workoutColors.background, flexDirection: 'row', gap: 7, paddingBottom: 6, paddingHorizontal: 18, paddingTop: 12 },
  sectionDot: { borderRadius: 2, height: 7, width: 7 },
  sectionTitle: { color: SUB, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },

  row: { alignItems: 'center', borderBottomColor: 'rgba(255,255,255,0.05)', borderBottomWidth: 1, flexDirection: 'row', paddingRight: 16 },
  rowSelect: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 13, minWidth: 0, paddingHorizontal: 16, paddingVertical: 11 },
  rowPicked: { backgroundColor: 'rgba(163,230,53,0.10)' },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.03)' },
  rowInPlan: { opacity: 0.45 },
  rowBar: { backgroundColor: LIME, bottom: 0, left: 0, position: 'absolute', top: 0, width: 3 },
  avatarRing: { borderColor: 'transparent', borderRadius: 30, borderWidth: 2, padding: 1 },
  avatarRingOn: { borderColor: LIME },
  avatar: { alignItems: 'center', backgroundColor: '#151A16', borderRadius: 25, height: 50, justifyContent: 'center', overflow: 'hidden', width: 50 },
  rowBody: { flex: 1, minWidth: 0 },
  rowName: { color: workoutColors.text, fontSize: 15.5, fontWeight: '600', lineHeight: 20 },
  rowNamePicked: { fontWeight: '800' },
  rowMetaLine: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 2 },
  rowMeta: { color: SUB, flexShrink: 1, fontSize: 12.5 },
  tag: { borderColor: 'rgba(163,230,53,0.4)', borderRadius: 5, borderWidth: 1, color: LIME, fontSize: 8.5, fontWeight: '900', letterSpacing: 0.6, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  info: { alignItems: 'center', height: 30, justifyContent: 'center', marginRight: -4, width: 30 },
  infoDot: { alignItems: 'center', backgroundColor: 'rgba(163,230,53,0.16)', borderRadius: 10, height: 19, justifyContent: 'center', width: 19 },
  infoText: { color: LIME, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), fontSize: 11, fontStyle: 'italic', fontWeight: '900' },

  empty: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 36 },
  emptyTitle: { color: workoutColors.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: SUB, fontSize: 12, marginTop: 4, textAlign: 'center' },

  addWrap: { left: 16, position: 'absolute', right: 16 },
  addPressed: { transform: [{ translateY: 4 }] },
  addButton: { alignItems: 'center', borderRadius: 18, height: 58, justifyContent: 'center' },
  addLip: Platform.select({
    web: { boxShadow: '0 5px 0 #4C8A12, 0 14px 30px rgba(0,0,0,0.55)' },
    default: { borderBottomColor: '#4C8A12', borderBottomWidth: 5, elevation: 10, shadowColor: '#000000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.5, shadowRadius: 16 },
  }) ?? {},
  addContent: { alignItems: 'center', flexDirection: 'row' },
  addText: { color: '#061006', fontSize: 15.5, fontWeight: '900', letterSpacing: 0.8 },
});

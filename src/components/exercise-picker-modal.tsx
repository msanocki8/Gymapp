/**
 * „Dodaj ćwiczenia” – wzór: podglad-plan-i-cwiczenia.html.
 * Wybór kilku ćwiczeń naraz: zaznaczasz, na dole wyjeżdża pasek „Dodaj N”, który woła onSelect
 * po kolei dla każdego zaznaczonego (rodzice – create-workout.tsx i workout-session.tsx – się nie zmieniają).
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
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CustomExerciseCreator } from '@/components/custom-exercise/custom-exercise-creator';
import { ExerciseInfoSheet } from '@/components/exercise-info-sheet';
import { ObsidianCard } from '@/components/obsidian-card';
import { workoutColors } from '@/components/workout-ui';
import { Exercise, ExerciseCategory, exerciseCategories, exerciseLibrary } from '@/constants/exercise-library';
import { exerciseThumbnails } from '@/constants/exercise-thumbnails';
import { useCustomExercises } from '@/lib/custom-exercise-store';
import { isCustomExerciseId, toLibraryExercise } from '@/lib/custom-exercises';
import type { Database } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

type FilterMode = 'part' | 'equipment';

type ExercisePickerModalProps = {
  /** Ćwiczenia, które już są w planie/treningu – pokazane jako „W PLANIE”, nie da się ich zaznaczyć drugi raz. */
  selectedExerciseIds: string[];
  recentExerciseIds: string[];
  /** Ćwiczenia tylko z tej sesji (stary mechanizm) – własne z Supabase przychodzą z useCustomExercises. */
  customExercises?: Exercise[];
  onClose: () => void;
  /** Wołane po kolei dla każdego zaznaczonego ćwiczenia po „Dodaj N”. */
  onSelect: (exercise: Exercise) => void;
  /** Nieużywane od kreatora własnych ćwiczeń – zostawione, żeby nie zmieniać ekranów, które go podają. */
  onAddCustomExercise?: (exercise: Exercise) => void;
};

const LIME = '#A3E635';
const GREEN = '#22C55E';
const SUB = '#9AA59E';
const MUTE = '#5F6A63';

const CATEGORY_COLORS: Record<ExerciseCategory, string> = {
  Klatka: '#A3E635',
  Plecy: '#4ADE80',
  Nogi: '#2F7D46',
  Barki: '#BEF264',
  Biceps: '#86EFAC',
  Triceps: '#60A5FA',
  Przedramię: '#C084FC',
  Core: '#65A30D',
};

const equipmentFilters = ['Sztanga', 'Hantle', 'Wyciąg', 'Maszyna', 'Masa ciała'];
type ExerciseCatalogRow = Database['public']['Tables']['exercise_catalog']['Row'];

function mapCatalogExercise(row: ExerciseCatalogRow): Exercise {
  const bundledExercise = exerciseLibrary.find((exercise) => exercise.id === row.id);
  const category = exerciseCategories.find((item) => item === row.category)
    ?? (row.category === 'Ramiona' ? bundledExercise?.category : undefined);
  if (!category) throw new Error(`Nieznana partia mięśniowa w katalogu: ${row.category}.`);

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

function musclesLine(exercise: Exercise) {
  const primary = (exercise.primaryMuscles ?? []).join(', ');
  return [exercise.equipment, primary].filter(Boolean).join(' · ');
}

function countLabel(count: number) {
  if (count === 1) return '1 ćwiczenie';
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return `${count} ${lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'ćwiczenia' : 'ćwiczeń'}`;
}

export function ExercisePickerModal({
  selectedExerciseIds,
  recentExerciseIds,
  customExercises = [],
  onClose,
  onSelect,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('part');
  const [filterValue, setFilterValue] = useState<string | null>(null);
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [picked, setPicked] = useState<Exercise[]>([]);
  const [isCreatorVisible, setCreatorVisible] = useState(false);
  const [catalogExercises, setCatalogExercises] = useState<Exercise[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [isCatalogLoading, setCatalogLoading] = useState(true);
  const { items: savedCustomItems } = useCustomExercises();
  const savedCustomExercises = useMemo(() => savedCustomItems.map(toLibraryExercise), [savedCustomItems]);

  useEffect(() => {
    let isMounted = true;

    async function loadCatalog() {
      try {
        const { data, error } = await requireSupabase()
          .from('exercise_catalog')
          .select('*')
          .order('name');

        if (error) throw new Error(error.message);
        if (!data || data.length === 0) throw new Error('Katalog ćwiczeń w Supabase jest pusty.');

        const exercises = data.map(mapCatalogExercise);
        if (isMounted) {
          setCatalogExercises(exercises);
          setCatalogError(null);
        }
      } catch (error) {
        if (isMounted) {
          setCatalogError(error instanceof Error ? error.message : 'Nieznany błąd pobierania katalogu.');
        }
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
    const builtInExercises = exerciseLibrary.filter((exercise) => !isCustomExerciseId(exercise.id));
    for (const exercise of [...savedCustomExercises, ...customExercises, ...builtInExercises]) {
      if (!unique.has(exercise.id)) unique.set(exercise.id, exercise);
    }
    for (const exercise of catalogExercises) {
      if (!isCustomExerciseId(exercise.id)) unique.set(exercise.id, exercise);
    }
    return [...unique.values()];
  }, [catalogExercises, customExercises, savedCustomExercises]);

  const visibleExercises = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pl-PL');
    return allExercises.filter((exercise) => {
      const matchesQuery = !normalizedQuery || [
        exercise.name,
        exercise.category,
        exercise.equipment,
        ...(exercise.primaryMuscles ?? []),
        ...(exercise.secondaryMuscles ?? []),
      ].some((value) => value.toLocaleLowerCase('pl-PL').includes(normalizedQuery));
      const matchesFilter = !filterValue || (
        filterMode === 'part' ? exercise.category === filterValue : matchesEquipment(exercise, filterValue)
      );
      return matchesQuery && matchesFilter;
    });
  }, [allExercises, filterMode, filterValue, query]);

  const sections = useMemo(() => {
    const custom = visibleExercises.filter((exercise) => isCustomExerciseId(exercise.id));
    const standard = visibleExercises.filter((exercise) => !isCustomExerciseId(exercise.id));
    return [
      ...(custom.length ? [{ key: 'custom', title: 'TWOJE ĆWICZENIA', color: LIME, exercises: custom }] : []),
      ...exerciseCategories
        .map((category) => ({
          key: category,
          title: category.toLocaleUpperCase('pl-PL'),
          color: CATEGORY_COLORS[category],
          exercises: standard.filter((exercise) => exercise.category === category),
        }))
        .filter((section) => section.exercises.length > 0),
    ];
  }, [visibleExercises]);

  const recentExercises = useMemo(
    () => recentExerciseIds
      .map((id) => allExercises.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => Boolean(exercise))
      .slice(0, 6),
    [allExercises, recentExerciseIds],
  );
  const showRecent = recentExercises.length > 0 && !query.trim() && !filterValue;

  const pickedIds = useMemo(() => new Set(picked.map((exercise) => exercise.id)), [picked]);
  const inPlan = (exercise: Exercise) => selectedExerciseIds.includes(exercise.id);

  function togglePicked(exercise: Exercise) {
    if (inPlan(exercise)) return;
    setPicked((current) => current.some((item) => item.id === exercise.id)
      ? current.filter((item) => item.id !== exercise.id)
      : [...current, exercise]);
  }

  function confirm() {
    const toAdd = picked.filter((exercise) => !inPlan(exercise));
    setPicked([]);
    toAdd.forEach((exercise) => onSelect(exercise));
    if (toAdd.length === 0) onClose();
  }

  const filterOptions = filterMode === 'part' ? exerciseCategories : equipmentFilters;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Wróć do planu" onPress={onClose} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.kicker}>BIBLIOTEKA ĆWICZEŃ</Text>
          <Text style={styles.title}>Dodaj ćwiczenia</Text>
        </View>
        <View style={styles.countPill}>
          <Text style={styles.countText}>{picked.length} WYBRANE</Text>
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, picked.length > 0 && styles.contentWithBar]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.search}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            accessibilityLabel="Szukaj ćwiczeń"
            value={query}
            onChangeText={setQuery}
            placeholder="Szukaj ćwiczenia lub mięśnia"
            placeholderTextColor={SUB}
            selectionColor={LIME}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Wyczyść wyszukiwanie" onPress={() => setQuery('')} hitSlop={8}>
              <Text style={styles.clearText}>✕</Text>
            </Pressable>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stwórz własne ćwiczenie"
          onPress={() => setCreatorVisible(true)}
          style={({ pressed }) => [pressed && styles.cardPressed]}>
          <ObsidianCard highlighted radius={20} contentStyle={styles.createBody}>
            <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.createPlus}>
              <Text style={styles.createPlusText}>+</Text>
            </LinearGradient>
            <View style={styles.flex}>
              <Text style={styles.createTitle}>Stwórz własne ćwiczenie</Text>
              <Text style={styles.createCaption}>Nie ma go w bibliotece? Dodaj w 20 sekund.</Text>
            </View>
            <Text style={styles.createArrow}>›</Text>
          </ObsidianCard>
        </Pressable>

        {isCatalogLoading ? <Text style={styles.catalogStatus}>Pobieranie katalogu z Supabase…</Text> : null}
        {catalogError ? (
          <View accessibilityRole="alert" style={styles.catalogWarning}>
            <Text style={styles.catalogWarningTitle}>Katalog online niedostępny</Text>
            <Text style={styles.catalogWarningText}>Wyświetlam katalog zapisany w aplikacji. Błąd Supabase: {catalogError}</Text>
          </View>
        ) : null}

        <View style={styles.filters}>
          <View style={styles.mode}>
            {([['part', 'Partie'], ['equipment', 'Sprzęt']] as const).map(([mode, label]) => (
              <Pressable
                key={mode}
                accessibilityRole="button"
                accessibilityState={{ selected: filterMode === mode }}
                onPress={() => {
                  setFilterMode(mode);
                  setFilterValue(null);
                }}
                style={[styles.modeButton, filterMode === mode && styles.modeButtonActive]}>
                <Text style={[styles.modeText, filterMode === mode && styles.modeTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.flex} contentContainerStyle={styles.chips}>
            <Chip label="Wszystkie" active={filterValue === null} onPress={() => setFilterValue(null)} />
            {filterOptions.map((option) => (
              <Chip
                key={option}
                label={option}
                dot={filterMode === 'part' ? CATEGORY_COLORS[option as ExerciseCategory] : undefined}
                active={filterValue === option}
                onPress={() => setFilterValue((current) => (current === option ? null : option))}
              />
            ))}
          </ScrollView>
        </View>

        {showRecent ? (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>OSTATNIO UŻYWANE</Text>
              <Text style={styles.sectionAside}>stuknij, żeby dodać</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recent} style={styles.recentScroll}>
              {recentExercises.map((exercise) => (
                <RecentTile
                  key={exercise.id}
                  exercise={exercise}
                  picked={pickedIds.has(exercise.id)}
                  inPlan={inPlan(exercise)}
                  onPress={() => togglePicked(exercise)}
                />
              ))}
            </ScrollView>
          </>
        ) : null}

        {sections.map((section) => (
          <View key={section.key}>
            <View style={styles.groupRow}>
              <View style={[styles.groupDot, { backgroundColor: section.color }]} />
              <Text style={styles.groupTitle}>{section.title}</Text>
              <Text style={styles.groupCount}>{section.exercises.length}</Text>
            </View>
            {section.exercises.map((exercise) => (
              <ExerciseRow
                key={exercise.id}
                exercise={exercise}
                picked={pickedIds.has(exercise.id)}
                inPlan={inPlan(exercise)}
                onPress={() => togglePicked(exercise)}
                onInfo={() => setInfoExercise(exercise)}
              />
            ))}
          </View>
        ))}

        {visibleExercises.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nic nie znaleziono</Text>
            <Text style={styles.emptyText}>Spróbuj innej nazwy albo stwórz własne ćwiczenie.</Text>
          </View>
        ) : null}
      </ScrollView>

      {picked.length > 0 && <SelectionBar picked={picked} onConfirm={confirm} />}

      {infoExercise && (
        <ExerciseInfoSheet
          key={infoExercise.id}
          exercise={infoExercise}
          selected={pickedIds.has(infoExercise.id)}
          inPlan={inPlan(infoExercise)}
          onToggle={() => togglePicked(infoExercise)}
          onClose={() => setInfoExercise(null)}
        />
      )}

      {isCreatorVisible && <CustomExerciseCreator
        visible
        onClose={() => setCreatorVisible(false)}
        onCreated={(exercise) => {
          setCreatorVisible(false);
          setQuery('');
          setFilterValue(null);
          setPicked((current) => (current.some((item) => item.id === exercise.id) ? current : [...current, exercise]));
        }}
      />}
    </View>
  );
}

function Chip({ label, dot, active, onPress }: { label: string; dot?: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      {dot ? <View style={[styles.chipDot, { backgroundColor: dot }]} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Thumb({ exercise, size, height }: { exercise: Exercise; size: number; height?: number }) {
  const thumbnail = exerciseThumbnails[exercise.id];
  const source = thumbnail ?? imageSource(exercise.image);
  const dimensions = { width: size, height: height ?? size };

  return (
    <View style={[styles.thumb, dimensions]}>
      {source ? <Image source={source} style={dimensions} resizeMode={thumbnail ? 'contain' : 'cover'} /> : <DumbbellIcon />}
    </View>
  );
}

function DumbbellIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 18 18">
      <Path d="M5 9h8M2.5 5.5h2.5v7H2.5zM13 5.5h2.5v7H13z" stroke={LIME} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

function AddMark({ active, dashed }: { active: boolean; dashed?: boolean }) {
  return (
    <View style={[styles.addMark, active && styles.addMarkActive, dashed && styles.addMarkDashed]}>
      <Text style={[styles.addMarkText, active && styles.addMarkTextActive]}>{active || dashed ? '✓' : '+'}</Text>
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
  return (
    <View style={[styles.row, picked && styles.rowPicked, inPlan && styles.rowInPlan]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: picked || inPlan, disabled: inPlan }}
        accessibilityLabel={`${exercise.name}${inPlan ? ', już w planie' : ''}`}
        disabled={inPlan}
        onPress={onPress}
        style={StyleSheet.absoluteFill}
      />
      {picked ? (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(163,230,53,0.10)', 'rgba(34,197,94,0.02)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View pointerEvents="none"><Thumb exercise={exercise} size={46} /></View>
      <View pointerEvents="none" style={styles.flex}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>{exercise.name}</Text>
          {inPlan ? <Text style={styles.tag}>W PLANIE</Text> : null}
          {!inPlan && isCustomExerciseId(exercise.id) ? <Text style={styles.tag}>WŁASNE</Text> : null}
        </View>
        <Text style={styles.rowMeta} numberOfLines={1}>{musclesLine(exercise)}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Szczegóły: ${exercise.name}`} onPress={onInfo} hitSlop={6} style={styles.info}>
        <Text style={styles.infoText}>i</Text>
      </Pressable>
      <View pointerEvents="none"><AddMark active={picked} dashed={inPlan} /></View>
    </View>
  );
}

function RecentTile({ exercise, picked, inPlan, onPress }: { exercise: Exercise; picked: boolean; inPlan: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked || inPlan, disabled: inPlan }}
      accessibilityLabel={exercise.name}
      disabled={inPlan}
      onPress={onPress}
      style={[styles.tile, picked && styles.tilePicked, inPlan && styles.rowInPlan]}>
      <View style={styles.tileImage}>
        <Thumb exercise={exercise} size={104} height={58} />
      </View>
      <Text style={styles.tileTitle} numberOfLines={2}>{exercise.name}</Text>
      <View style={styles.tileMark}>
        <AddMark active={picked} dashed={inPlan} />
      </View>
    </Pressable>
  );
}

function SelectionBar({ picked, onConfirm }: { picked: Exercise[]; onConfirm: () => void }) {
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(shown, {
      toValue: 1,
      duration: 240,
      easing: Easing.bezier(0.32, 0.72, 0, 1),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [shown]);

  const list = picked;
  const names = list.slice(-2).map((exercise) => exercise.name.split(' ')[0]).join(', ') + (list.length > 2 ? '…' : '');

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.barWrap, { opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [120, 0] }) }] }]}>
      <LinearGradient colors={[LIME, 'rgba(163,230,53,0.3)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.barEdge}>
        <View style={styles.bar}>
          <View style={styles.stack}>
            {list.slice(-3).map((exercise, index) => (
              <View key={exercise.id} style={[styles.stackItem, index > 0 && styles.stackItemOverlap]}>
                <Thumb exercise={exercise} size={28} />
              </View>
            ))}
          </View>
          <View style={styles.flex}>
            <Text style={styles.barTitle}>{countLabel(list.length)}</Text>
            <Text style={styles.barNames} numberOfLines={1}>{names}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Dodaj ${countLabel(list.length)}`} onPress={onConfirm} style={({ pressed }) => [pressed && styles.pressed]}>
            <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.barButton}>
              <Text style={styles.barButtonText}>{list.length > 1 ? `Dodaj ${list.length}` : 'Dodaj'}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: workoutColors.background, flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  cardPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },

  header: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingBottom: 10, paddingHorizontal: 18, paddingTop: 8 },
  iconButton: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 13, borderWidth: 1, height: 38, justifyContent: 'center', width: 38 },
  backArrow: { color: LIME, fontSize: 26, lineHeight: 30, marginTop: -2 },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: LIME, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: workoutColors.text, fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  countPill: { backgroundColor: 'rgba(163,230,53,0.1)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  countText: { color: LIME, fontSize: 10.5, fontWeight: '800', letterSpacing: 1 },

  content: { paddingBottom: 30, paddingHorizontal: 18 },
  contentWithBar: { paddingBottom: 120 },
  search: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 15, borderWidth: 1, flexDirection: 'row', gap: 9, height: 46, marginBottom: 10, paddingHorizontal: 14 },
  searchIcon: { color: SUB, fontSize: 18 },
  searchInput: { color: workoutColors.text, flex: 1, fontSize: 14, height: 44, minWidth: 0, paddingVertical: 0 },
  clearText: { color: SUB, fontSize: 15 },

  createBody: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  createPlus: { alignItems: 'center', borderRadius: 12, height: 36, justifyContent: 'center', width: 36 },
  createPlusText: { color: '#061006', fontSize: 22, fontWeight: '800', lineHeight: 26, marginTop: -2 },
  createTitle: { color: workoutColors.text, fontSize: 14, fontWeight: '900' },
  createCaption: { color: SUB, fontSize: 11.5, marginTop: 1 },
  createArrow: { color: LIME, fontSize: 22 },

  catalogStatus: { color: SUB, fontSize: 11, marginTop: 10 },
  catalogWarning: { backgroundColor: '#2A2116', borderColor: '#80592E', borderRadius: 12, borderWidth: 1, marginTop: 10, padding: 12 },
  catalogWarningTitle: { color: '#FFD18A', fontSize: 12, fontWeight: '800', marginBottom: 4 },
  catalogWarningText: { color: '#D5C2A5', fontSize: 11, lineHeight: 16 },

  filters: { alignItems: 'center', flexDirection: 'row', gap: 8, marginRight: -18, marginTop: 14 },
  mode: { backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 11, borderWidth: 1, flexDirection: 'row', padding: 3 },
  modeButton: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  modeButtonActive: { backgroundColor: 'rgba(163,230,53,0.14)' },
  modeText: { color: SUB, fontSize: 11.5, fontWeight: '800' },
  modeTextActive: { color: LIME },
  chips: { gap: 6, paddingRight: 18 },
  chip: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { backgroundColor: 'rgba(163,230,53,0.08)', borderColor: LIME },
  chipDot: { borderRadius: 4, height: 7, width: 7 },
  chipText: { color: '#CFD7D1', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: LIME },

  sectionRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 9, marginHorizontal: 2, marginTop: 18 },
  sectionLabel: { color: SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4 },
  sectionAside: { color: MUTE, fontSize: 10.5, fontWeight: '700' },
  recentScroll: { marginHorizontal: -18 },
  recent: { gap: 8, paddingHorizontal: 18 },
  tile: { backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)', borderRadius: 15, borderWidth: 1, padding: 9, width: 124 },
  tilePicked: { backgroundColor: 'rgba(163,230,53,0.07)', borderColor: LIME },
  tileImage: { borderRadius: 10, height: 58, marginBottom: 7, overflow: 'hidden' },
  tileTitle: { color: workoutColors.text, fontSize: 12, fontWeight: '800', lineHeight: 15, minHeight: 30 },
  tileMark: { position: 'absolute', right: 12, top: 12, transform: [{ scale: 0.75 }] },

  groupRow: { alignItems: 'center', flexDirection: 'row', gap: 7, marginBottom: 7, marginHorizontal: 2, marginTop: 16 },
  groupDot: { borderRadius: 3, height: 8, width: 8 },
  groupTitle: { color: SUB, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  groupCount: { color: MUTE, fontSize: 10, fontWeight: '800', marginLeft: 'auto' },

  row: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.06)', borderRadius: 15, borderWidth: 1, flexDirection: 'row', gap: 11, marginBottom: 6, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 9 },
  rowPicked: { borderColor: LIME },
  rowInPlan: { opacity: 0.5 },
  thumb: { alignItems: 'center', backgroundColor: '#1A201C', borderRadius: 12, justifyContent: 'center', overflow: 'hidden' },
  rowTitleLine: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  rowTitle: { color: workoutColors.text, flexShrink: 1, fontSize: 13.5, fontWeight: '800' },
  rowMeta: { color: SUB, fontSize: 11, marginTop: 2 },
  tag: { backgroundColor: 'rgba(163,230,53,0.15)', borderColor: 'rgba(163,230,53,0.4)', borderRadius: 5, borderWidth: 1, color: LIME, fontSize: 8.5, fontWeight: '900', letterSpacing: 0.6, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  info: { alignItems: 'center', borderColor: 'rgba(255,255,255,0.12)', borderRadius: 13, borderWidth: 1, height: 26, justifyContent: 'center', width: 26 },
  infoText: { color: SUB, fontSize: 11, fontStyle: 'italic', fontWeight: '800' },
  addMark: { alignItems: 'center', borderColor: 'rgba(163,230,53,0.45)', borderRadius: 17, borderWidth: 1.5, height: 34, justifyContent: 'center', width: 34 },
  addMarkActive: { backgroundColor: LIME, borderColor: LIME },
  addMarkDashed: { borderStyle: 'dashed' },
  addMarkText: { color: LIME, fontSize: 17, fontWeight: '900', lineHeight: 20 },
  addMarkTextActive: { color: '#061006' },

  empty: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 30 },
  emptyTitle: { color: workoutColors.text, fontSize: 14, fontWeight: '800' },
  emptyText: { color: SUB, fontSize: 12, marginTop: 4, textAlign: 'center' },

  barWrap: { bottom: 24, left: 12, position: 'absolute', right: 12 },
  barEdge: {
    borderRadius: 22,
    padding: 1,
    ...Platform.select({
      web: { boxShadow: '0 18px 40px rgba(0,0,0,0.7)' },
      default: { elevation: 12, shadowColor: '#000000', shadowOffset: { width: 0, height: 18 }, shadowOpacity: 0.7, shadowRadius: 20 },
    }),
  },
  bar: { alignItems: 'center', backgroundColor: '#0B0F0C', borderRadius: 21, flexDirection: 'row', gap: 10, paddingLeft: 12, paddingRight: 9, paddingVertical: 9 },
  stack: { flexDirection: 'row' },
  stackItem: { borderColor: '#0B0F0C', borderRadius: 10, borderWidth: 2, overflow: 'hidden' },
  stackItemOverlap: { marginLeft: -8 },
  barTitle: { color: workoutColors.text, fontSize: 13.5, fontWeight: '800' },
  barNames: { color: SUB, fontSize: 12 },
  barButton: { alignItems: 'center', borderRadius: 14, height: 44, justifyContent: 'center', paddingHorizontal: 16 },
  barButtonText: { color: '#061006', fontSize: 15, fontWeight: '900' },
});

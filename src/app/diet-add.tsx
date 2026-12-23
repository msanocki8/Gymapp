import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  AddIcon,
  AddModeBar,
  AddOwnProductButton,
  AddPrimaryButton,
  BarcodeGlyph,
  DescribeInput,
  FlowStrip,
  FoodList,
  FoodListRow,
  HintChips,
  ManualCodeField,
  MutedNote,
  OrDivider,
  PhotoSourceTiles,
  PillButton,
  PrivacyNote,
  SearchField,
  SectionEyebrow,
  ShutterBar,
  SourceFooter,
  StepHeader,
  Viewfinder,
  ViewfinderPrompt,
} from '@/components/diet/add-ui';
import { Chip, DietField, DietHeader, dietUi } from '@/components/diet/diet-ui';
import { AiEstimateResult } from '@/components/diet/ai-estimate-result';
import { formatKcal } from '@/components/diet/diet-summary-card';
import { ObsidianCard } from '@/components/obsidian-card';
import { WorkoutButton, WorkoutScreen } from '@/components/workout-ui';
import { useAuth } from '@/hooks/use-auth';
import { addFoodToDay, useDietDay } from '@/hooks/use-diet';
import type { DietVisionItem } from '@/lib/diet-vision';
import { MEALS, parseGrams, round1, scaleNutrients, toLocalDateKey, type Macros, type MealKey } from '@/lib/nutrition';
import { addMealEntries, createCustomFood, findByBarcode, loadRecentEntries, searchSavedFoods } from '@/services/diet-repository';
import { analyzeMealPhoto, compressMealPhoto } from '@/services/diet-vision';
import { fetchOffProduct, isBarcode, mapOffProduct, searchOffProducts, type FoodItem, type OffProduct } from '@/services/open-food-facts';

const QUICK_GRAMS = [50, 100, 150, 200, 250];
const MEAL_KEYS = new Set<MealKey>(MEALS.map((meal) => meal.key));

function errorText(reason: unknown, fallback: string) {
  if (reason instanceof Error && reason.name === 'AbortError') return null;
  return reason instanceof Error ? reason.message : fallback;
}

type AddMode = 'search' | 'amount' | 'custom' | 'barcode' | 'vision' | 'vision-detailed' | 'vision-results';
type VisionDraft = { item: DietVisionItem; grams: string };

function visionNutrientsPer100(item: DietVisionItem): Macros {
  const factor = 100 / item.estimated_grams;
  return {
    kcal: item.calories * factor,
    protein: item.protein * factor,
    carbs: item.carbs * factor,
    fat: item.fat * factor,
  };
}

async function fetchScannedFood(barcode: string): Promise<FoodItem | null> {
  const apiUrl = process.env.EXPO_PUBLIC_OPEN_FOOD_FACTS_API_URL?.trim()
    || (Platform.OS === 'web' ? '/api/open-food-facts' : 'https://gymapp-one-lemon.vercel.app/api/open-food-facts');
  const response = await fetch(`${apiUrl}?barcode=${encodeURIComponent(barcode)}`, {
    headers: { Accept: 'application/json' },
  });
  const result = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
      ? result.error
      : 'Nie udało się pobrać produktu z Open Food Facts.';
    throw new Error(message);
  }
  if (
    typeof result !== 'object'
    || result === null
    || !('status' in result)
    || result.status !== 1
    || !('product' in result)
    || typeof result.product !== 'object'
    || result.product === null
    || Array.isArray(result.product)
  ) {
    return null;
  }
  const product = result.product as OffProduct;
  return mapOffProduct({ ...product, code: product.code ?? barcode });
}

function getScannedBarcode(value: string) {
  const text = value.trim();
  if (isBarcode(text)) return text;
  return text.match(/(?:^|\/)(\d{8,14})(?:\.json)?(?:\/|[?#]|$)/)?.[1] ?? null;
}

export default function DietAddScreen() {
  const router = useRouter();
  const { user, session } = useAuth();
  const userId = user?.id ?? null;
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const params = useLocalSearchParams<{ meal?: string; date?: string; mode?: string }>();
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? '') ? params.date! : toLocalDateKey(new Date());
  const { targets } = useDietDay(dateKey);
  const [meal, setMeal] = useState<MealKey>(MEAL_KEYS.has(params.meal as MealKey) ? (params.meal as MealKey) : 'breakfast');

  const [mode, setMode] = useState<AddMode>(() => {
    if (params.mode === 'barcode') return 'barcode';
    if (params.mode === 'vision') return 'vision';
    if (params.mode === 'vision-detailed') return 'vision-detailed';
    return 'search';
  });
  const isDetailedVision = params.mode === 'vision-detailed';
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState<FoodItem[]>([]);
  const [online, setOnline] = useState<FoodItem[]>([]);
  const [recent, setRecent] = useState<(FoodItem & { lastGrams: number | null })[]>([]);
  const [quickAddFeedback, setQuickAddFeedback] = useState<{ name: string; grams: number } | null>(null);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [quickAdding, setQuickAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [immediateSearchRequest, setImmediateSearchRequest] = useState(0);

  const [food, setFood] = useState<FoodItem | null>(null);
  const [gramsText, setGramsText] = useState('100');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [custom, setCustom] = useState({ name: '', brand: '', kcal: '', protein: '', carbs: '', fat: '', barcode: '' });
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [manualBarcode, setManualBarcode] = useState('');
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [visionDrafts, setVisionDrafts] = useState<VisionDraft[]>([]);
  const [visionPhoto, setVisionPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [visionDescription, setVisionDescription] = useState('');
  const abort = useRef<AbortController | null>(null);
  const barcodeLock = useRef(false);
  const quickAddTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ostatnio jedzone – wartości na 100 g odtwarzamy z zapisanego wpisu.
  useEffect(() => {
    if (!userId) return;
    loadRecentEntries(userId)
      .then((entries) =>
        setRecent(entries.map((entry) => {
          const factor = 100 / entry.grams;
          return {
            source: entry.source,
            id: entry.sourceId ?? entry.id,
            name: entry.name,
            brand: entry.brand,
            barcode: entry.source === 'off' ? entry.sourceId : null,
            imageUrl: null,
            kcal: Math.round(entry.kcal * factor),
            protein: round1(entry.protein * factor),
            carbs: round1(entry.carbs * factor),
            fat: round1(entry.fat * factor),
            lastGrams: entry.grams > 0 ? entry.grams : null,
          };
        })))
      .catch((reason: unknown) => console.warn('Nie udało się wczytać ostatnio jedzonych produktów.', reason));
  }, [userId]);

  useEffect(() => () => {
    if (quickAddTimer.current) clearTimeout(quickAddTimer.current);
  }, []);

  // Saved foods and Open Food Facts are both searched as the user types.
  useEffect(() => {
    const text = query.trim();
    abort.current?.abort();
    if (!userId || text.length < 2) return;
    const controller = new AbortController();
    abort.current = controller;

    const savedTimer = setTimeout(() => {
      if (isBarcode(text)) return;
      searchSavedFoods(userId, text)
        .then((items) => !controller.signal.aborted && setSaved(items))
        .catch((reason: unknown) => {
          if (!controller.signal.aborted) {
            setSearchError(errorText(reason, 'Nie udało się wczytać zapisanych produktów.'));
          }
        });
    }, 300);

    const shouldSearchOff = isBarcode(text) || text.length >= 3 || immediateSearchRequest > 0;
    const offTimer = shouldSearchOff ? setTimeout(async () => {
      if (!controller.signal.aborted) setSearching(true);
      try {
        if (isBarcode(text)) {
          const found = (await findByBarcode(userId, text)) ?? (await fetchOffProduct(text, controller.signal));
          if (controller.signal.aborted) return;
          setSaved([]);
          setOnline(found ? [found] : []);
          if (!found) setSearchError('Nie ma produktu z takim kodem. Dodaj go jako własny.');
        } else if (text.length >= 3) {
          const items = await searchOffProducts(text, controller.signal);
          if (!controller.signal.aborted) setOnline(items);
        }
      } catch (reason) {
        if (!controller.signal.aborted) setSearchError(errorText(reason, 'Wyszukiwanie nie powiodło się.'));
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, immediateSearchRequest ? 0 : 650) : null;

    return () => {
      clearTimeout(savedTimer);
      if (offTimer) clearTimeout(offTimer);
      controller.abort();
    };
  }, [query, userId, immediateSearchRequest]);

  const results = useMemo(() => {
    if (!userId || query.trim().length < 2) return [];
    const ids = new Set(saved.map((item) => `${item.source}:${item.id}`));
    return [...saved, ...online.filter((item) => !ids.has(`${item.source}:${item.id}`))];
  }, [userId, query, saved, online]);
  const isSearching = searching && Boolean(userId) && query.trim().length >= 2;

  const grams = parseGrams(gramsText);
  const preview = food && grams ? scaleNutrients(food, grams) : null;

  const pick = (item: FoodItem) => {
    setFood(item);
    setGramsText('100');
    setSaveError(null);
    setMode('amount');
  };

  const selectAddMode = (selected: 'search' | 'scan' | 'photo' | 'describe') => {
    const routeMode = selected === 'scan'
      ? 'barcode'
      : selected === 'photo'
        ? 'vision'
        : selected === 'describe'
          ? 'vision-detailed'
          : 'search';
    const nextMode: AddMode = routeMode === 'barcode'
      ? 'barcode'
      : routeMode === 'vision'
        ? 'vision'
        : routeMode === 'vision-detailed'
          ? 'vision-detailed'
          : 'search';
    setMode(nextMode);
    router.replace({ pathname: '/diet-add', params: { meal, date: dateKey, mode: routeMode } });
  };

  const quickAddRecent = async (item: FoodItem, grams: number) => {
    if (!userId || quickAdding) return;
    Keyboard.dismiss();
    setQuickAdding(true);
    setQuickAddError(null);
    setQuickAddFeedback(null);
    try {
      await addFoodToDay(userId, { dateKey, meal, food: item, grams });
      setQuickAddFeedback({ name: item.name, grams });
      if (quickAddTimer.current) clearTimeout(quickAddTimer.current);
      quickAddTimer.current = setTimeout(() => setQuickAddFeedback(null), 4500);
    } catch (reason) {
      setQuickAddError(errorText(reason, 'Nie udało się szybko dodać produktu.'));
    } finally {
      setQuickAdding(false);
    }
  };

  const handleBarcode = async (value: string) => {
    const barcode = getScannedBarcode(value);
    if (barcodeLock.current || !barcode) {
      if (!barcode) setScanError('Zeskanowany kod nie zawiera kodu produktu Open Food Facts.');
      return;
    }

    barcodeLock.current = true;
    setScanBusy(true);
    setScanError(null);
    try {
      const found = await fetchScannedFood(barcode);
      if (!found) throw new Error('Nie znaleziono produktu z tym kodem w Open Food Facts.');
      pick(found);
    } catch (reason) {
      setScanError(errorText(reason, 'Nie udało się odczytać produktu.'));
      barcodeLock.current = false;
    } finally {
      setScanBusy(false);
    }
  };

  const chooseMealPhoto = async (source: 'camera' | 'library') => {
    if (analyzingPhoto) return;
    setVisionError(null);
    try {
      if (source === 'camera' && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setVisionError('Zezwól na dostęp do aparatu, aby zrobić zdjęcie posiłku.');
          return;
        }
      }

      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled || !result.assets[0]) return;

      setAnalyzingPhoto(true);
      const { uri } = result.assets[0];
      const base64 = await compressMealPhoto(uri);
      setVisionPhoto({ uri, base64 });
      if (!isDetailedVision) {
        const items = await analyzeMealPhoto(base64, session?.access_token ?? null);
        setVisionDrafts(items.map((item) => ({ item, grams: String(item.estimated_grams) })));
        setSaveError(null);
        setMode('vision-results');
      }
    } catch (reason) {
      setVisionError(errorText(reason, 'Nie udało się przygotować zdjęcia do analizy.'));
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const recalculateVision = async (description = visionDescription) => {
    if ((!visionPhoto && !description.trim()) || analyzingPhoto || saving) return;
    setVisionDescription(description);
    setAnalyzingPhoto(true);
    setVisionError(null);
    try {
      const items = await analyzeMealPhoto(
        visionPhoto?.base64 ?? null,
        session?.access_token ?? null,
        isDetailedVision ? description : undefined,
      );
      setVisionDrafts(items.map((item) => ({ item, grams: String(item.estimated_grams) })));
      setSaveError(null);
      setMode('vision-results');
    } catch (reason) {
      setVisionError(errorText(reason, 'Nie udało się oszacować dania.'));
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const validVisionDrafts = visionDrafts.every((draft) => parseGrams(draft.grams) !== null);
  const changeVisionGrams = (index: number, grams: string) => {
    setVisionDrafts((current) => current.map((draft, draftIndex) => (
      draftIndex === index ? { ...draft, grams } : draft
    )));
  };
  const saveVisionEntries = async () => {
    if (!userId || !visionDrafts.length || !validVisionDrafts || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const entries = visionDrafts.map(({ item, grams: gramsTextValue }) => {
        const grams = parseGrams(gramsTextValue)!;
        const macros = scaleNutrients(visionNutrientsPer100(item), grams);
        return { name: item.name, grams, macros };
      });
      await addMealEntries(userId, { dateKey, meal, entries });
      router.back();
    } catch (reason) {
      setSaveError(errorText(reason, 'Nie udało się dodać składników do posiłku.'));
      setSaving(false);
    }
  };

  const add = async () => {
    if (!userId || !food || !grams) return;
    setSaving(true);
    setSaveError(null);
    try {
      await addFoodToDay(userId, { dateKey, meal, food, grams });
      router.back();
    } catch (reason) {
      setSaveError(errorText(reason, 'Nie udało się dodać produktu.'));
      setSaving(false);
    }
  };

  const customValues = {
    kcal: Number(custom.kcal.replace(',', '.')),
    protein: Number((custom.protein || '0').replace(',', '.')),
    carbs: Number((custom.carbs || '0').replace(',', '.')),
    fat: Number((custom.fat || '0').replace(',', '.')),
  };
  const customValid =
    custom.name.trim().length > 0 &&
    custom.kcal.trim() !== '' &&
    customValues.kcal >= 0 && customValues.kcal <= 1000 &&
    [customValues.protein, customValues.carbs, customValues.fat].every((value) => Number.isFinite(value) && value >= 0 && value <= 100) &&
    (custom.barcode.trim() === '' || /^[0-9]{6,14}$/.test(custom.barcode.trim()));

  const saveCustom = async () => {
    if (!userId || !customValid) return;
    setSaving(true);
    setSaveError(null);
    try {
      const created = await createCustomFood(userId, { name: custom.name, brand: custom.brand, barcode: custom.barcode, ...customValues });
      setSaving(false);
      pick(created);
    } catch (reason) {
      setSaveError(errorText(reason, 'Nie udało się zapisać produktu.'));
      setSaving(false);
    }
  };

  const mealLabel = MEALS.find((item) => item.key === meal)?.label ?? '';

  return (
    <WorkoutScreen>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {mode === 'search' ? (
          <>
            <DietHeader eyebrow={`DODAJ DO: ${mealLabel.toUpperCase()}`} title="Znajdź produkt" />
            <AddModeBar active="search" onSelect={selectAddMode} />
            <SearchField
              value={query}
              onChangeText={(text) => {
                setSearchError(null);
                setImmediateSearchRequest(0);
                setSearching(Boolean(userId && (text.trim().length >= 3 || isBarcode(text))));
                setSaved([]);
                setOnline([]);
                setQuery(text);
              }}
              onSubmit={() => {
                setSearchError(null);
                if (query.trim().length >= 3 || isBarcode(query)) {
                  setSearching(Boolean(userId));
                  setImmediateSearchRequest((value) => value + 1);
                }
              }}
              onScan={() => selectAddMode('scan')}
              loading={isSearching}
              autoFocus
            />
            <HintChips items={['min. 3 znaki', 'Enter = szukaj od razu', 'kod: 8–14 cyfr']} />

            {searchError ? <Text style={dietUi.error}>{searchError}</Text> : null}
            <SectionEyebrow>{query.trim() ? 'WYNIKI' : 'OSTATNIO JEDZONE'}</SectionEyebrow>
            <FoodList>
              {query.trim() ? (
                results.length ? results.map((item, index) => (
                  <FoodListRow
                    key={`${item.source}:${item.id}`}
                    name={item.name}
                    source={item.source}
                    protein={item.protein}
                    carbs={item.carbs}
                    fat={item.fat}
                    kcalPer100={item.kcal}
                    onPress={() => pick(item)}
                    last={index === results.length - 1}
                  />
                )) : (
                  <MutedNote center>{isSearching ? 'Szukam…' : query.trim().length < 2 ? 'Wpisz co najmniej 2 znaki.' : 'Brak wyników.'}</MutedNote>
                )
              ) : recent.length ? recent.map((item, index) => {
                const lastGrams = item.lastGrams;
                return (
                  <FoodListRow
                    key={`${item.source}:${item.id}`}
                    name={item.name}
                    source={item.source}
                    protein={item.protein}
                    carbs={item.carbs}
                    fat={item.fat}
                    kcalPer100={item.kcal}
                    onPress={() => pick(item)}
                    onQuickAdd={lastGrams === null ? undefined : () => { void quickAddRecent(item, lastGrams); }}
                    last={index === recent.length - 1}
                  />
                );
              }) : <MutedNote center>Brak ostatnio dodanych produktów.</MutedNote>}
            </FoodList>
            {quickAddError ? <Text style={dietUi.error}>{quickAddError}</Text> : null}
            <AddOwnProductButton
              onPress={() => {
                setCustom((current) => ({ ...current, name: isBarcode(query) ? '' : query.trim(), barcode: isBarcode(query) ? query.trim() : '' }));
                setSaveError(null);
                setMode('custom');
              }}
            />
            <SourceFooter />
          </>
        ) : null}

        {mode === 'barcode' ? (
          <>
            <DietHeader eyebrow={`DODAJ DO: ${mealLabel.toUpperCase()}`} title="Skanuj kod produktu" />
            <AddModeBar active="scan" onSelect={selectAddMode} />
            <Viewfinder height={300} laser>
              {cameraPermission?.granted ? (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
                  onBarcodeScanned={scanBusy ? undefined : (result) => { void handleBarcode(result.data); }}
                  onMountError={(event) => setScanError(event.message)}
                />
              ) : (
                <ViewfinderPrompt
                  icon={<BarcodeGlyph />}
                  text={cameraPermission ? 'Ustaw kod kreskowy albo QR w ramce' : 'Sprawdzam dostęp do aparatu…'}
                  action={cameraPermission ? <PillButton label="Włącz aparat" onPress={() => { void requestCameraPermission(); }} /> : undefined}
                />
              )}
            </Viewfinder>
            <MutedNote center>Aparat poprosi o zgodę tylko raz.</MutedNote>
            {scanError ? <Text style={dietUi.error}>{scanError}</Text> : null}
            <OrDivider />
            <ManualCodeField
              value={manualBarcode}
              onChangeText={setManualBarcode}
              onSubmit={() => {
                barcodeLock.current = false;
                void handleBarcode(manualBarcode);
              }}
              loading={scanBusy}
            />
          </>
        ) : null}

        {mode === 'vision' ? (
          <>
            <DietHeader eyebrow={`DODAJ DO: ${mealLabel.toUpperCase()}`} title="Zdjęcie posiłku" />
            <AddModeBar active="photo" onSelect={selectAddMode} />
            <Viewfinder height={340}>
              {visionPhoto ? (
                <Image source={{ uri: visionPhoto.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <ViewfinderPrompt
                  icon={<AddIcon name="camera" size={46} strokeWidth={1.6} />}
                  title="Całe danie w kadrze"
                  text="AI oszacuje składniki i wartości odżywcze – potem możesz je poprawić."
                />
              )}
            </Viewfinder>
            <HintChips variant="tip" items={['☀️ dobre światło', '⬇️ z góry', '🍴 widelec obok = skala']} />
            <ShutterBar
              onShoot={() => { void chooseMealPhoto('camera'); }}
              onGallery={() => { void chooseMealPhoto('library'); }}
              onPrecise={() => selectAddMode('describe')}
              busy={analyzingPhoto}
            />
            {visionError ? <Text style={dietUi.error}>{visionError}</Text> : null}
            <PrivacyNote>Zdjęcie jest analizowane jednorazowo i nie trafia do bazy ani Storage.</PrivacyNote>
          </>
        ) : null}

        {mode === 'vision-detailed' ? (
          <>
            <DietHeader eyebrow={`DODAJ DO: ${mealLabel.toUpperCase()}`} title="Dokładny pomiar AI" />
            <AddModeBar active="describe" onSelect={selectAddMode} />
            <StepHeader number={1} title="Zdjęcie" note="opcjonalnie" />
            <PhotoSourceTiles
              onCamera={() => { void chooseMealPhoto('camera'); }}
              onGallery={() => { void chooseMealPhoto('library'); }}
            />
            {visionPhoto ? (
              <View style={styles.visionThumbRow}>
                <Image
                  accessibilityLabel="Zdjęcie wybranego posiłku"
                  source={{ uri: visionPhoto.uri }}
                  style={styles.visionThumb}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Usuń wybrane zdjęcie"
                  onPress={() => setVisionPhoto(null)}
                  style={styles.visionThumbRemove}>
                  <Text style={styles.visionThumbRemoveText}>×</Text>
                </Pressable>
              </View>
            ) : null}
            <StepHeader number={2} title="Opisz danie" note="albo samo to" />
            <DescribeInput value={visionDescription} onChangeText={setVisionDescription} />
            <HintChips
              variant="add"
              items={['duża porcja', 'z sosem', 'bez frytek', 'napój 0,5 l']}
              onPick={(text) => setVisionDescription((current) => (
                current.trim() ? `${current.replace(/[,\s]+$/, '')}, ${text}` : text
              ))}
            />
            <FlowStrip />
            {visionError ? <Text style={dietUi.error}>{visionError}</Text> : null}
            <AddPrimaryButton
              label={analyzingPhoto ? 'Analizuję danie' : visionDrafts.length ? 'Przelicz ponownie' : 'Analizuj danie'}
              onPress={() => { void recalculateVision(); }}
              disabled={!visionPhoto && !visionDescription.trim()}
              loading={analyzingPhoto}
            />
            <MutedNote center>Wartości AI to szacunek – poprawisz je przed zapisem.</MutedNote>
          </>
        ) : null}

        {mode === 'vision-results' ? (
          <>
            <DietHeader
              eyebrow={`DODAJ DO: ${mealLabel.toUpperCase()}`}
              title={isDetailedVision ? 'Pomiar z agentem AI' : 'Wykryte składniki'}
            />
            {visionError ? <Text style={dietUi.error}>{visionError}</Text> : null}
            {saveError && isDetailedVision ? <Text style={dietUi.error}>{saveError}</Text> : null}
            {visionDrafts.length && isDetailedVision ? (
              <AiEstimateResult
                description={visionDescription}
                hasPhoto={Boolean(visionPhoto)}
                items={visionDrafts.map(({ item, grams }, index) => ({
                  id: String(index),
                  name: item.name,
                  per100: visionNutrientsPer100(item),
                  grams: parseGrams(grams) ?? 0,
                  aiGrams: item.estimated_grams,
                }))}
                onChangeGrams={(id, grams) => changeVisionGrams(Number(id), String(grams))}
                onRecalculate={(description) => { void recalculateVision(description); }}
                recalculating={analyzingPhoto}
                onAdd={() => { void saveVisionEntries(); }}
                adding={saving}
                addDisabled={!validVisionDrafts || !userId}
                dailyGoal={targets}
              />
            ) : visionDrafts.length ? (
              <>
                <Text style={dietUi.muted}>Sprawdź gramaturę każdego składnika przed zapisaniem.</Text>
                {visionDrafts.map(({ item, grams }, index) => {
                  const amountValue = parseGrams(grams);
                  const factor = amountValue ? amountValue / item.estimated_grams : 0;
                  return (
                    <ObsidianCard key={`${item.name}-${index}`} contentStyle={styles.amountCard}>
                      <Text style={styles.foodName}>{item.name}</Text>
                      <DietField
                        label="GRAMATURA"
                        suffix="g"
                        value={grams}
                        onChangeText={(value) => changeVisionGrams(index, value)}
                        keyboardType="decimal-pad"
                      />
                      <Text style={dietUi.muted}>
                        {amountValue ? `${Math.round(item.calories * factor)} kcal · B ${round1(item.protein * factor)} · W ${round1(item.carbs * factor)} · T ${round1(item.fat * factor)}` : 'Podaj poprawną gramaturę.'}
                      </Text>
                    </ObsidianCard>
                  );
                })}
                {saveError ? <Text style={dietUi.error}>{saveError}</Text> : null}
                <WorkoutButton
                  label={saving ? 'Dodaję składniki…' : `Dodaj do: ${mealLabel}`}
                  onPress={() => { void saveVisionEntries(); }}
                  disabled={!validVisionDrafts || saving || !userId}
                />
              </>
            ) : (
              <ObsidianCard contentStyle={styles.amountCard}>
                <Text style={dietUi.muted}>Nie udało się oszacować składników. Doprecyzuj opis lub dodaj zdjęcie i spróbuj ponownie.</Text>
                <WorkoutButton
                  label={isDetailedVision ? 'Wróć do analizy' : 'Wybierz inne zdjęcie'}
                  onPress={() => setMode(isDetailedVision ? 'vision-detailed' : 'vision')}
                />
              </ObsidianCard>
            )}
          </>
        ) : null}

        {mode === 'amount' && food ? (
          <>
            <DietHeader eyebrow="ILE ZJADŁEŚ?" title={food.name} />
            <ObsidianCard contentStyle={styles.amountCard}>
              <Text style={dietUi.muted}>
                {food.brand ? `${food.brand} · ` : ''}na 100 g: {food.kcal} kcal · B {round1(food.protein)} · W {round1(food.carbs)} · T {round1(food.fat)}
              </Text>
              <DietField label="ILOŚĆ" suffix="g / ml" value={gramsText} onChangeText={setGramsText} keyboardType="decimal-pad" selectTextOnFocus />
              <View style={dietUi.chips}>
                {QUICK_GRAMS.map((value) => (
                  <Chip key={value} label={`${value} g`} active={grams === value} onPress={() => setGramsText(String(value))} />
                ))}
              </View>
              <View style={styles.previewRow}>
                <View style={styles.previewMain}>
                  <Text style={styles.previewKcal}>{preview ? formatKcal(preview.kcal) : '–'}</Text>
                  <Text style={styles.previewUnit}>kcal</Text>
                </View>
                {(['protein', 'carbs', 'fat'] as const).map((key) => (
                  <View key={key} style={styles.previewMacro}>
                    <Text style={styles.previewMacroValue}>{preview ? String(preview[key]).replace('.', ',') : '–'} g</Text>
                    <Text style={styles.previewUnit}>{key === 'protein' ? 'białko' : key === 'carbs' ? 'węgle' : 'tłuszcze'}</Text>
                  </View>
                ))}
              </View>
            </ObsidianCard>

            <Text style={dietUi.sectionEyebrow}>POSIŁEK</Text>
            <View style={dietUi.chips}>
              {MEALS.map((item) => <Chip key={item.key} label={item.label} active={meal === item.key} onPress={() => setMeal(item.key)} />)}
            </View>

            {saveError ? <Text style={dietUi.error}>{saveError}</Text> : null}
            <WorkoutButton label={saving ? 'Dodaję…' : `Dodaj do: ${mealLabel}`} onPress={add} disabled={!grams || saving || !userId} />
            <Pressable onPress={() => setMode('search')} style={styles.textButton}>
              <Text style={styles.textButtonLabel}>Wybierz inny produkt</Text>
            </Pressable>
          </>
        ) : null}

        {mode === 'custom' ? (
          <>
            <DietHeader eyebrow="WŁASNY PRODUKT" title="Nowy produkt" />
            <ObsidianCard contentStyle={styles.amountCard}>
              <DietField label="NAZWA" value={custom.name} onChangeText={(name) => setCustom((c) => ({ ...c, name }))} placeholder="np. Pierogi mamy" maxLength={120} />
              <DietField label="MARKA (opcjonalnie)" value={custom.brand} onChangeText={(brand) => setCustom((c) => ({ ...c, brand }))} maxLength={80} />
              <Text style={dietUi.sectionEyebrow}>WARTOŚCI NA 100 G</Text>
              <View style={styles.fieldRow}>
                <DietField label="KCAL" value={custom.kcal} onChangeText={(kcal) => setCustom((c) => ({ ...c, kcal }))} keyboardType="decimal-pad" />
                <DietField label="BIAŁKO" suffix="g" value={custom.protein} onChangeText={(protein) => setCustom((c) => ({ ...c, protein }))} keyboardType="decimal-pad" />
              </View>
              <View style={styles.fieldRow}>
                <DietField label="WĘGLE" suffix="g" value={custom.carbs} onChangeText={(carbs) => setCustom((c) => ({ ...c, carbs }))} keyboardType="decimal-pad" />
                <DietField label="TŁUSZCZE" suffix="g" value={custom.fat} onChangeText={(fat) => setCustom((c) => ({ ...c, fat }))} keyboardType="decimal-pad" />
              </View>
              <DietField label="KOD KRESKOWY (opcjonalnie)" value={custom.barcode} onChangeText={(barcode) => setCustom((c) => ({ ...c, barcode }))} keyboardType="number-pad" maxLength={14} />
            </ObsidianCard>
            {saveError ? <Text style={dietUi.error}>{saveError}</Text> : null}
            <WorkoutButton label={saving ? 'Zapisuję…' : 'Zapisz i dodaj'} onPress={saveCustom} disabled={!customValid || saving || !userId} />
            <Pressable onPress={() => setMode('search')} style={styles.textButton}>
              <Text style={styles.textButtonLabel}>Wróć do wyszukiwania</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
      {mode === 'search' && quickAddFeedback ? (
        <View style={styles.addConfirmation} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <View style={styles.confirmationIcon}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" accessible={false}>
              <Path d="m5 12 4 4L19 6" stroke="#142307" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <View style={styles.confirmationCopy}>
            <Text style={styles.confirmationTitle}>Dodano do posiłku</Text>
            <Text style={styles.confirmationDetail}>
              {quickAddFeedback.name} · {quickAddFeedback.grams} g
            </Text>
          </View>
        </View>
      ) : null}
    </WorkoutScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  addConfirmation: {
    alignItems: 'center',
    backgroundColor: '#182916',
    borderColor: '#8DD335',
    borderRadius: 19,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 10,
    marginTop: 6,
    padding: 12,
  },
  confirmationIcon: {
    alignItems: 'center',
    backgroundColor: '#ACEB3C',
    borderRadius: 13,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  confirmationCopy: { flex: 1, minWidth: 0 },
  confirmationTitle: { color: '#C4F76C', fontSize: 15, fontWeight: '900' },
  confirmationDetail: { color: '#F0F6ED', fontSize: 13, fontWeight: '700', marginTop: 3 },
  page: { gap: 12, paddingBottom: 40, paddingHorizontal: 16, paddingTop: 12 },
  foodName: { color: '#F5F7F2', fontSize: 14, fontWeight: '800' },
  amountCard: { gap: 12, padding: 16 },
  fieldRow: { columnGap: 10, flexDirection: 'row' },
  previewRow: {
    alignItems: 'flex-end',
    borderTopColor: 'rgba(255,255,255,0.06)',
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  previewMain: { alignItems: 'flex-start' },
  previewKcal: { color: '#4ADE80', fontSize: 30, fontVariant: ['tabular-nums'], fontWeight: '900' },
  previewUnit: { color: '#8A948C', fontSize: 10.5, fontWeight: '800' },
  previewMacro: { alignItems: 'center' },
  previewMacroValue: { color: '#F5F7F2', fontSize: 15, fontWeight: '800' },
  textButton: { alignItems: 'center', paddingVertical: 8 },
  textButtonLabel: { color: '#8A948C', fontSize: 13, fontWeight: '700' },
  visionThumbRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  visionThumb: { borderRadius: 14, height: 76, width: 96 },
  visionThumbRemove: {
    alignItems: 'center',
    backgroundColor: '#26332A',
    borderColor: 'rgba(163,230,53,0.35)',
    borderRadius: 12,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    marginLeft: -20,
    marginTop: -8,
    width: 28,
  },
  visionThumbRemoveText: { color: '#F5F7F2', fontSize: 18, fontWeight: '800', lineHeight: 20 },
});

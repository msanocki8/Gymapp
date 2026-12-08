import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { ObsidianCard } from '@/components/obsidian-card';
import { ProfileIcon } from '@/components/profile/profile-icons';
import {
  clampGrams,
  foodKind,
  formatAmount,
  scaleMacros,
  suggestPortions,
  sumMacros,
  type PortionIcon,
  type Per100Values,
} from '@/lib/diet/ai-portions';

/** One ingredient returned by the AI. `grams` is controlled by the parent screen. */
export type AiEstimateItem = {
  id: string;
  name: string;
  per100: Per100Values;
  grams: number;
  /** Grams the AI proposed first – used for the ½ / 1 / 1,5 / 2 portion pictures of food. */
  aiGrams?: number;
};

export type DailyMacroGoal = { protein: number; carbs: number; fat: number };

const LIME = '#A3E635';
// Macro shades – the same three greens as the muscle bars on "Wybierz trening".
const MACRO = { protein: '#A3E635', carbs: '#4ADE80', fat: '#2F7D46' } as const;

export function AiEstimateResult({
  description,
  hasPhoto = false,
  items,
  onChangeGrams,
  onRecalculate,
  recalculating = false,
  onAdd,
  adding = false,
  addDisabled = false,
  dailyGoal,
}: {
  description: string;
  hasPhoto?: boolean;
  items: AiEstimateItem[];
  onChangeGrams: (id: string, grams: number) => void;
  onRecalculate: (description: string) => void;
  recalculating?: boolean;
  onAdd: () => void;
  adding?: boolean;
  addDisabled?: boolean;
  /** Daily protein/carbs/fat target in grams – bars under the numbers show the share of the day. */
  dailyGoal?: DailyMacroGoal | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);

  const total = useMemo(() => sumMacros(items), [items]);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const portions = selected ? suggestPortions(selected.name, selected.aiGrams ?? selected.grams) : [];
  const cannotRecalculate = recalculating || adding || (!hasPhoto && !(editing ? draft : description).trim());
  const cannotAdd = addDisabled || adding || recalculating || items.length === 0;

  function editDescription() {
    if (editing) return;
    setDraft(description);
    setEditing(true);
  }

  function recalculate() {
    const text = draft.trim();
    if (cannotRecalculate) return;
    setEditing(false);
    onRecalculate(text);
  }

  return (
    <View style={styles.wrap}>
      {/* Twój opis – dymek jak w czacie + ↻ */}
      <View style={styles.saidRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Przelicz jeszcze raz"
          disabled={cannotRecalculate}
          onPress={editing ? recalculate : () => onRecalculate(description)}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}>
          {recalculating ? <ActivityIndicator color={LIME} /> : <RedoIcon />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edytuj opis posiłku"
          onPress={editDescription}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}>
          <ProfileIcon name="pencil" size={19} />
        </Pressable>
        {editing ? (
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={recalculate}
            autoFocus
            returnKeyType="send"
            maxLength={300}
            placeholder="Co zjadłeś?"
            placeholderTextColor="#7F8983"
            selectionColor="#22C55E"
            style={[styles.bubble, styles.bubbleInput]}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Popraw opis"
            onPress={editDescription}
            style={styles.bubble}>
            <Text style={styles.bubbleText} numberOfLines={3}>{description || 'Dodaj opis zdjęcia'}</Text>
          </Pressable>
        )}
      </View>

      {/* Składniki */}
      {items.map((item) => (
        <IngredientRow
          key={item.id}
          item={item}
          selected={items.length > 1 && item.id === selected?.id}
          onSelect={() => setSelectedId(item.id)}
          onChangeGrams={(grams) => onChangeGrams(item.id, grams)}
        />
      ))}

      {/* 3 boxy makro – odcienie zieleni */}
      <View style={styles.macros}>
        <MacroBox label="Białko" value={total.protein} goal={dailyGoal?.protein} color={MACRO.protein} />
        <MacroBox label="Węgle" value={total.carbs} goal={dailyGoal?.carbs} color={MACRO.carbs} />
        <MacroBox label="Tłuszcz" value={total.fat} goal={dailyGoal?.fat} color={MACRO.fat} />
      </View>

      {/* Porcje jako obrazki – dla zaznaczonego składnika */}
      {selected ? (
        <View style={styles.portions}>
          {portions.map((portion) => {
            const on = portion.grams === selected.grams;
            return (
              <Pressable
                key={`${portion.icon}-${portion.grams}`}
                accessibilityRole="button"
                accessibilityLabel={`${portion.label} – ${portion.grams} g`}
                accessibilityState={{ selected: on }}
                onPress={() => onChangeGrams(selected.id, clampGrams(portion.grams))}
                style={[styles.portion, on && styles.portionOn]}>
                <PortionGlyph icon={portion.icon} color={on ? LIME : '#9AA69F'} />
                <Text style={[styles.portionText, on && { color: '#D9F99D' }]}>{portion.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Przycisk dzielony: ✓ Dodaj | 210 KCAL */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Dodaj, ${Math.round(total.kcal)} kcal`}
        accessibilityState={{ disabled: cannotAdd }}
        disabled={cannotAdd}
        onPress={onAdd}
        style={styles.addLip}>
        {({ pressed }) => (
          <View style={[styles.add, { transform: [{ translateY: pressed ? 4 : 0 }], marginBottom: pressed ? 0 : 4 }]}>
            <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.addLeft}>
              {adding ? <ActivityIndicator color="#04210F" /> : <CheckIcon />}
              <Text style={styles.addText}>Dodaj</Text>
            </LinearGradient>
            <View style={styles.addRight}>
              <Text style={styles.addKcal}>{Math.round(total.kcal)}</Text>
              <Text style={styles.addKcalLabel}>KCAL</Text>
            </View>
          </View>
        )}
      </Pressable>
    </View>
  );
}

function IngredientRow({
  item,
  selected,
  onSelect,
  onChangeGrams,
}: {
  item: AiEstimateItem;
  selected: boolean;
  onSelect: () => void;
  onChangeGrams: (grams: number) => void;
}) {
  const kcal = scaleMacros(item.per100, item.grams).kcal;
  const drink = foodKind(item.name) === 'drink';

  return (
    <Pressable onPress={onSelect} accessibilityLabel={item.name}>
      <ObsidianCard highlighted={selected} contentStyle={styles.item}>
        <View style={styles.pic}>
          <PortionGlyph icon={drink ? 'bottle' : 'portion'} color={LIME} size={30} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.itemKcal}>{Math.round(kcal)} kcal</Text>
        </View>
        <View style={styles.stepper}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mniej o 10 g" hitSlop={6} onPress={() => onChangeGrams(clampGrams(item.grams - 10))} style={styles.stepBtn}>
            <Text style={styles.stepSign}>−</Text>
          </Pressable>
          <TextInput
            accessibilityLabel={`Gramatura: ${item.name}`}
            value={item.grams ? String(item.grams) : ''}
            onFocus={onSelect}
            onChangeText={(value) => onChangeGrams(clampGrams(Number(value.replace(/\D/g, ''))))}
            selectTextOnFocus
            keyboardType="number-pad"
            maxLength={4}
            selectionColor="#22C55E"
            style={styles.gramsInput}
          />
          <Text style={styles.gramsUnit}>g</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Więcej o 10 g" hitSlop={6} onPress={() => onChangeGrams(clampGrams(item.grams + 10))} style={styles.stepBtn}>
            <Text style={styles.stepSign}>+</Text>
          </Pressable>
        </View>
      </ObsidianCard>
    </Pressable>
  );
}

function MacroBox({ label, value, goal, color }: { label: string; value: number; goal?: number; color: string }) {
  const share = goal && goal > 0 ? Math.min(1, value / goal) : null;
  return (
    <View style={styles.macro} accessibilityLabel={`${label}: ${formatAmount(value)} g`}>
      <Text style={styles.macroValue}>
        {formatAmount(value)}
        <Text style={styles.macroUnit}> g</Text>
      </Text>
      <View style={styles.macroLabelRow}>
        <View style={[styles.macroDot, { backgroundColor: color }]} />
        <Text style={styles.macroLabel}>{label}</Text>
      </View>
      {share !== null ? (
        <View style={styles.macroTrack}>
          <View style={[styles.macroFill, { width: `${share * 100}%` as const, backgroundColor: color }]} />
        </View>
      ) : null}
    </View>
  );
}

function PortionGlyph({ icon, color, size = 30 }: { icon: PortionIcon; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {icon === 'glass' && (
        <>
          <Path {...p} fill="#000" d="M6.5 5h11l-1.6 14.2a1 1 0 0 1-1 .8H9.1a1 1 0 0 1-1-.8Z" />
          <Path {...p} fill="none" d="M7.2 10h9.6" />
        </>
      )}
      {icon === 'can' && (
        <>
          <Path {...p} fill="#000" d="M8 4.5h8l1 2v12l-1 2H8l-1-2v-12Z" />
          <Path {...p} fill="none" d="M7 7h10M7 17h10" />
        </>
      )}
      {icon === 'bottle' && (
        <>
          <Path {...p} fill="#000" d="M10 2.5h4v3l1.5 2.5V20a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 20V8l1.5-2.5Z" />
          <Path {...p} fill="none" d="M8.5 12h7" />
        </>
      )}
      {icon === 'bigBottle' && (
        <>
          <Path {...p} fill="#000" d="M9.5 1.5h5v3l2.5 3.5v12.5A1.5 1.5 0 0 1 15.5 22h-7A1.5 1.5 0 0 1 7 20.5V8l2.5-3.5Z" />
          <Path {...p} fill="none" d="M7 12h10M7 16h10" />
        </>
      )}
      {icon === 'portion' && (
        <>
          <Path {...p} fill="#000" d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" />
          <Rect {...p} fill="none" x={9} y={6} width={6} height={3} rx={1.5} />
        </>
      )}
    </Svg>
  );
}

function RedoIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={LIME} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M19 12a7 7 0 1 1-2.1-5" />
      <Path d="M19.5 4v4h-4" />
    </Svg>
  );
}

function CheckIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#04210F" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  saidRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 },
  iconButton: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#0B0D0B', borderWidth: 1.5, borderColor: 'rgba(163,230,53,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  iconPressed: { opacity: 0.7 },
  bubble: {
    flexShrink: 1, minWidth: 0, backgroundColor: '#1B4325', borderWidth: 1, borderColor: 'rgba(163,230,53,0.35)',
    borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 4,
    paddingVertical: 10, paddingHorizontal: 14,
  },
  bubbleInput: { flex: 1, color: '#F5F7F2', fontSize: 15, fontWeight: '700' },
  bubbleText: { color: '#F5F7F2', fontSize: 15, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  pic: {
    width: 52, height: 52, borderRadius: 16, backgroundColor: '#0F2E1A', borderWidth: 1.5, borderColor: 'rgba(163,230,53,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  itemName: { color: '#F5F7F2', fontSize: 15, fontWeight: '900', lineHeight: 19 },
  itemKcal: { color: LIME, fontSize: 13, fontWeight: '800', marginTop: 2 },
  stepper: {
    flexDirection: 'row', alignItems: 'center', height: 46, borderRadius: 23, backgroundColor: '#000',
    borderWidth: 2, borderColor: 'rgba(163,230,53,0.5)',
  },
  stepBtn: { width: 38, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepSign: { color: LIME, fontSize: 24, fontWeight: '500', lineHeight: 28 },
  gramsInput: { width: 48, color: '#F5F7F2', fontSize: 17, fontWeight: '900', textAlign: 'center', padding: 0 },
  gramsUnit: { color: '#9AA69F', fontSize: 14, fontWeight: '800', marginLeft: -4 },
  macros: { flexDirection: 'row', gap: 8 },
  macro: {
    flex: 1, borderRadius: 16, backgroundColor: '#000', borderWidth: 1.5, borderColor: 'rgba(163,230,53,0.28)',
    paddingTop: 12, paddingBottom: 11, paddingHorizontal: 10, alignItems: 'center',
  },
  macroValue: { color: '#F5F7F2', fontSize: 24, fontWeight: '900' },
  macroUnit: { fontSize: 14, color: '#9AA69F' },
  macroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  macroDot: { width: 9, height: 9, borderRadius: 3 },
  macroLabel: { color: '#C9D1CB', fontSize: 12, fontWeight: '800' },
  macroTrack: { alignSelf: 'stretch', height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 8, overflow: 'hidden' },
  macroFill: { height: '100%', borderRadius: 3 },
  portions: { flexDirection: 'row', gap: 8 },
  portion: {
    flex: 1, height: 76, borderRadius: 16, backgroundColor: '#000', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  portionOn: { borderColor: LIME, backgroundColor: 'rgba(163,230,53,0.1)' },
  portionText: { color: '#C9D1CB', fontSize: 12, fontWeight: '800' },
  addLip: { borderRadius: 999, backgroundColor: '#3f7a0f', marginTop: 2 },
  add: { height: 58, borderRadius: 999, flexDirection: 'row', overflow: 'hidden' },
  addLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  addText: { color: '#04210F', fontSize: 17, fontWeight: '900' },
  addRight: { width: 112, backgroundColor: '#0B1A0E', borderLeftWidth: 2, borderLeftColor: '#000', alignItems: 'center', justifyContent: 'center' },
  addKcal: { color: LIME, fontSize: 18, fontWeight: '900', lineHeight: 20 },
  addKcalLabel: { color: '#9AA69F', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
});

/**
 * Klocki wyglądu ekranów dodawania w Diecie (Szukaj / Skanuj / Zdjęcie / Opisz AI).
 * Wartości 1:1 z podglądu `podglad-dieta-dodawanie.html`. Tylko wygląd – logikę (szukanie, aparat, AI) podaje ekran.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { ObsidianCard } from '@/components/obsidian-card';

type CrossPlatformShadow = ViewStyle & { boxShadow?: string };

const LIME = '#A3E635';
const DARK = '#06210D';

function shadow(web: string, color: string, opacity: number, radius: number): CrossPlatformShadow {
  return Platform.select<CrossPlatformShadow>({
    web: { boxShadow: web },
    default: { elevation: 6, shadowColor: color, shadowOffset: { width: 0, height: 0 }, shadowOpacity: opacity, shadowRadius: radius },
  }) ?? {};
}

const glowSoft = shadow('0 0 14px rgba(163, 230, 53, 0.18)', LIME, 0.2, 10);
const glowMid = shadow('0 0 18px rgba(163, 230, 53, 0.35)', LIME, 0.35, 12);
const glowStrong = shadow('0 0 22px rgba(163, 230, 53, 0.4)', LIME, 0.45, 14);
const glowButton = shadow('0 0 24px rgba(34, 197, 94, 0.4)', '#22C55E', 0.45, 16);

// ── Ikony (własne SVG, viewBox 24) ───────────────────────────────────────

export type AddIconName = 'search' | 'scan' | 'camera' | 'sparkle' | 'gallery' | 'plus' | 'lock';

export function AddIcon({ name, size = 18, color = LIME, strokeWidth = 2 }: { name: AddIconName; size?: number; color?: string; strokeWidth?: number }) {
  const common = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'search' ? (
        <>
          <Circle cx={11} cy={11} r={6.5} {...common} />
          <Path d="M16 16l4.5 4.5" {...common} />
        </>
      ) : null}
      {name === 'scan' ? <Path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M17 9v6" {...common} /> : null}
      {name === 'camera' ? (
        <>
          <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...common} />
          <Circle cx={12} cy={13} r={3.5} {...common} />
        </>
      ) : null}
      {name === 'sparkle' ? (
        <Path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z" {...common} />
      ) : null}
      {name === 'gallery' ? (
        <>
          <Rect x={4} y={5} width={16} height={14} rx={3} {...common} />
          <Path d="M4 16l5-5 4 4 3-3 4 4" {...common} />
          <Circle cx={15.5} cy={9.5} r={1.5} {...common} />
        </>
      ) : null}
      {name === 'plus' ? <Path d="M12 5v14M5 12h14" {...common} /> : null}
      {name === 'lock' ? (
        <>
          <Rect x={5} y={10} width={14} height={10} rx={2} {...common} />
          <Path d="M8 10V7a4 4 0 018 0v3" {...common} />
        </>
      ) : null}
    </Svg>
  );
}

// ── Pasek trybów ─────────────────────────────────────────────────────────

export type AddMode = 'search' | 'scan' | 'photo' | 'describe';

const MODES: { key: AddMode; label: string; icon: AddIconName }[] = [
  { key: 'search', label: 'Szukaj', icon: 'search' },
  { key: 'scan', label: 'Skanuj', icon: 'scan' },
  { key: 'photo', label: 'Zdjęcie', icon: 'camera' },
  { key: 'describe', label: 'Opisz AI', icon: 'sparkle' },
];

export function AddModeBar({ active, onSelect }: { active: AddMode; onSelect: (mode: AddMode) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.modes}>
      {MODES.map((mode) => {
        const on = mode.key === active;
        return (
          <Pressable
            key={mode.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => !on && onSelect(mode.key)}
            style={({ pressed }) => [styles.mode, on && styles.modeOn, on && glowSoft, pressed && !on && styles.pressed]}>
            <AddIcon name={mode.icon} color={on ? LIME : '#8A948C'} />
            <Text style={[styles.modeLabel, on && styles.modeLabelOn]}>{mode.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Szukaj ───────────────────────────────────────────────────────────────

export function SearchField({
  value,
  onChangeText,
  onSubmit,
  onScan,
  loading = false,
  autoFocus = false,
  placeholder = 'Nazwa lub kod kreskowy',
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  onScan?: () => void;
  loading?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <AddIcon name="search" color="#8A948C" />
      <TextInput
        autoFocus={autoFocus}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        placeholder={placeholder}
        placeholderTextColor="#5F6962"
        selectionColor={LIME}
        style={styles.searchInput}
      />
      {loading ? <ActivityIndicator color={LIME} size="small" style={styles.searchSpinner} /> : null}
      {onScan ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Skanuj kod kreskowy" onPress={onScan} style={({ pressed }) => [pressed && styles.pressed]}>
          <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.scanButton}>
            <AddIcon name="scan" size={20} color={DARK} strokeWidth={2.2} />
          </LinearGradient>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Małe szare chipy podpowiedzi („min. 3 znaki”) albo limonkowe wskazówki (variant="tip"). */
export function HintChips({ items, variant = 'hint', onPick }: { items: string[]; variant?: 'hint' | 'tip' | 'add'; onPick?: (item: string) => void }) {
  return (
    <View style={styles.chips}>
      {items.map((item) => {
        const chip = (
          <View style={[styles.chip, variant !== 'hint' && styles.chipTip]}>
            <Text style={[styles.chipText, variant !== 'hint' && styles.chipTipText]}>{variant === 'add' ? `+ ${item}` : item}</Text>
          </View>
        );
        return onPick ? (
          <Pressable key={item} accessibilityRole="button" onPress={() => onPick(item)} style={({ pressed }) => [pressed && styles.pressed]}>
            {chip}
          </Pressable>
        ) : (
          <View key={item}>{chip}</View>
        );
      })}
    </View>
  );
}

export function SectionEyebrow({ children }: { children: string }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

function amount(value: number) {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** Lista produktów w ramce obsydianowej – w środek wkładasz <FoodListRow />. */
export function FoodList({ children }: { children: ReactNode }) {
  return <ObsidianCard contentStyle={styles.foodList}>{children}</ObsidianCard>;
}

export function FoodListRow({
  name,
  source,
  protein,
  carbs,
  fat,
  kcalPer100,
  onPress,
  onQuickAdd,
  last = false,
}: {
  name: string;
  source: 'custom' | 'off';
  protein: number;
  carbs: number;
  fat: number;
  kcalPer100: number;
  onPress: () => void;
  /** Małe „+”: dodaj od razu (np. w ostatniej ilości). Bez tego przycisku nie ma. */
  onQuickAdd?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <Text style={styles.rowName} numberOfLines={1}>{name}</Text>
        <View style={styles.rowMeta}>
          <View style={[styles.src, source === 'off' ? styles.srcOff : styles.srcOwn]}>
            <Text style={[styles.srcText, source === 'off' ? styles.srcOffText : styles.srcOwnText]}>{source === 'off' ? 'OFF' : 'WŁASNY'}</Text>
          </View>
          <Text style={styles.rowMacros} numberOfLines={1}>
            B {amount(protein)} · W {amount(carbs)} · T {amount(fat)}
          </Text>
        </View>
      </View>
      <View style={styles.rowKcal}>
        <Text style={styles.rowKcalValue}>{Math.round(kcalPer100)}</Text>
        <Text style={styles.rowKcalUnit}>kcal/100 g</Text>
      </View>
      {onQuickAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dodaj ponownie: ${name}`}
          hitSlop={6}
          onPress={(event) => {
            event.stopPropagation();
            onQuickAdd();
          }}
          style={({ pressed }) => [styles.quickAdd, pressed && styles.pressed]}>
          <AddIcon name="plus" size={13} strokeWidth={3.2} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function AddOwnProductButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.ownAdd, pressed && styles.pressed]}>
      <AddIcon name="plus" size={22} />
      <View>
        <Text style={styles.ownAddTitle}>Dodaj własny produkt</Text>
        <Text style={styles.ownAddHint}>np. domowy obiad – wartości na 100 g</Text>
      </View>
    </Pressable>
  );
}

export function SourceFooter() {
  return <Text style={styles.footer}>Dane produktów: Open Food Facts (ODbL)</Text>;
}

// ── Aparat: wizjer ───────────────────────────────────────────────────────

function Laser() {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    progress.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [progress, reducedMotion]);
  const style = useAnimatedStyle(() => ({ top: `${30 + progress.get() * 40}%` }));
  return (
    <Animated.View pointerEvents="none" style={[styles.laser, glowMid, style]}>
      <LinearGradient colors={['transparent', LIME, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/**
 * Wizjer z limonkowymi rogami. W środek wkładasz albo podgląd aparatu (<CameraView style={StyleSheet.absoluteFill} />),
 * albo <ViewfinderPrompt />. `laser` = linia skanera kodów.
 */
export function Viewfinder({ height, laser = false, children, style }: { height: number; laser?: boolean; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.viewfinder, { height }, style]}>
      <LinearGradient colors={['#16201A', '#070A08']} start={{ x: 0.5, y: 0.35 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      {children}
      <View pointerEvents="none" style={[styles.corner, styles.c1]} />
      <View pointerEvents="none" style={[styles.corner, styles.c2]} />
      <View pointerEvents="none" style={[styles.corner, styles.c3]} />
      <View pointerEvents="none" style={[styles.corner, styles.c4]} />
      {laser ? <Laser /> : null}
    </View>
  );
}

export function ViewfinderPrompt({ icon, title, text, action }: { icon?: ReactNode; title?: string; text?: string; action?: ReactNode }) {
  return (
    <View style={styles.vfContent}>
      {icon}
      {title ? <Text style={styles.vfTitle}>{title}</Text> : null}
      {text ? <Text style={styles.vfText}>{text}</Text> : null}
      {action}
    </View>
  );
}

export function BarcodeGlyph() {
  const bars: [number, number][] = [[0, 3], [6, 1.5], [10, 4], [17, 2], [22, 1.5], [26, 4], [33, 2], [38, 3], [44, 1.5], [48, 3]];
  return (
    <Svg width={54} height={40} viewBox="0 0 54 40">
      {bars.map(([x, w]) => <Rect key={x} x={x} y={0} width={w} height={40} fill="#3F4842" />)}
    </Svg>
  );
}

/** Zielona pigułka w środku wizjera („Włącz aparat”). */
export function PillButton({ label, icon = 'camera', onPress, disabled = false }: { label: string; icon?: AddIconName; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.pillWrap, glowMid, (pressed || disabled) && styles.pressed]}>
      <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.pill}>
        <AddIcon name={icon} size={18} color={DARK} strokeWidth={2.2} />
        <Text style={styles.pillText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** Dół ekranu „Zdjęcie posiłku”: Galeria · okrągły spust · Dokładnie. */
export function ShutterBar({ onShoot, onGallery, onPrecise, busy = false }: { onShoot: () => void; onGallery: () => void; onPrecise?: () => void; busy?: boolean }) {
  return (
    <View style={styles.shutterRow}>
      <Pressable accessibilityRole="button" onPress={onGallery} style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
        <View style={styles.sideButton}><AddIcon name="gallery" size={22} color="#C9D1CB" strokeWidth={1.8} /></View>
        <Text style={styles.sideLabel}>Galeria</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Zrób zdjęcie" disabled={busy} onPress={onShoot} style={({ pressed }) => [styles.shutter, glowStrong, pressed && styles.shutterPressed]}>
        <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.shutterCore}>
          {busy ? <ActivityIndicator color={DARK} /> : null}
        </LinearGradient>
      </Pressable>
      {onPrecise ? (
        <Pressable accessibilityRole="button" onPress={onPrecise} style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
          <View style={styles.sideButton}><AddIcon name="sparkle" size={22} color="#C9D1CB" strokeWidth={1.8} /></View>
          <Text style={styles.sideLabel}>Dokładnie</Text>
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
    </View>
  );
}

export function PrivacyNote({ children }: { children: string }) {
  return (
    <View style={styles.privacy}>
      <AddIcon name="lock" size={16} />
      <Text style={styles.privacyText}>{children}</Text>
    </View>
  );
}

// ── Opisz AI ─────────────────────────────────────────────────────────────

export function StepHeader({ number, title, note }: { number: number; title: string; note?: string }) {
  return (
    <View style={styles.stepHead}>
      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{number}</Text></View>
      <Text style={styles.stepTitle}>{title}</Text>
      {note ? <Text style={styles.stepNote}>{note}</Text> : null}
    </View>
  );
}

/** Dwa kafle obok siebie: „Zrób zdjęcie” (pełna zieleń) i „Z galerii” (obrys). */
export function PhotoSourceTiles({ onCamera, onGallery, selected }: { onCamera: () => void; onGallery: () => void; selected?: ReactNode }) {
  return (
    <View style={styles.two}>
      <Pressable accessibilityRole="button" onPress={onCamera} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
        <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tileIcon}>
          <AddIcon name="camera" size={22} color={DARK} />
        </LinearGradient>
        <Text style={styles.tileText}>Zrób zdjęcie</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onGallery} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
        <View style={[styles.tileIcon, styles.tileIconGhost]}>
          <AddIcon name="gallery" size={22} strokeWidth={1.8} />
        </View>
        <Text style={styles.tileText}>Z galerii</Text>
      </Pressable>
      {selected}
    </View>
  );
}

export function DescribeInput({ value, onChangeText, max = 300, placeholder = "np. Burger Drwala z McDonald's (możesz podać sam opis)" }: { value: string; onChangeText: (text: string) => void; max?: number; placeholder?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.describeWrap}>
      <TextInput
        multiline
        value={value}
        onChangeText={(text) => onChangeText(text.slice(0, max))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor="#5F6962"
        selectionColor={LIME}
        textAlignVertical="top"
        style={[styles.describe, focused && styles.describeFocused]}
      />
      <Text style={styles.count}>{value.length} / {max}</Text>
    </View>
  );
}

export function FlowStrip() {
  const steps: [string, string][] = [['✍️', 'Ty'], ['🤖', 'AI liczy'], ['✏️', 'poprawiasz'], ['✓', 'zapis']];
  return (
    <View style={styles.flow}>
      {steps.map(([emoji, label], index) => (
        <View key={label} style={styles.flowPart}>
          {index > 0 ? <Text style={styles.flowArrow}>→</Text> : null}
          <View style={styles.flowItem}>
            <Text style={styles.flowEmoji}>{emoji}</Text>
            <Text style={styles.flowLabel}>{label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Główny przycisk ekranu (pełna szerokość, 56 px, ikona po lewej). */
export function AddPrimaryButton({ label, icon = 'sparkle', onPress, disabled = false, loading = false }: { label: string; icon?: AddIconName; onPress: () => void; disabled?: boolean; loading?: boolean }) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [styles.primaryWrap, !off && glowButton, pressed && styles.primaryPressed]}>
      <LinearGradient colors={off ? ['#26332A', '#1B241E'] : ['#22C55E', LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.primary}>
        {loading ? <ActivityIndicator color={DARK} /> : <AddIcon name={icon} size={18} color={off ? '#6B756D' : DARK} strokeWidth={2.2} />}
        <Text style={[styles.primaryText, off && styles.primaryTextOff]}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function MutedNote({ children, center = false }: { children: string; center?: boolean }) {
  return <Text style={[styles.muted, center && styles.center]}>{children}</Text>;
}

// ── Skanuj: ręczny kod ───────────────────────────────────────────────────

export function OrDivider({ label = 'ALBO WPISZ' }: { label?: string }) {
  return (
    <View style={styles.or}>
      <View style={styles.orLine} />
      <Text style={styles.orText}>{label}</Text>
      <View style={styles.orLine} />
    </View>
  );
}

export function ManualCodeField({ value, onChangeText, onSubmit, loading = false }: { value: string; onChangeText: (text: string) => void; onSubmit: () => void; loading?: boolean }) {
  return (
    <View style={styles.manual}>
      <TextInput
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, '').slice(0, 14))}
        onSubmitEditing={onSubmit}
        keyboardType="number-pad"
        returnKeyType="search"
        placeholder="Kod kreskowy (8–14 cyfr)"
        placeholderTextColor="#5F6962"
        selectionColor={LIME}
        style={styles.manualInput}
      />
      <Pressable accessibilityRole="button" disabled={loading} onPress={onSubmit} style={({ pressed }) => [styles.go, pressed && styles.pressed]}>
        {loading ? <ActivityIndicator color={LIME} size="small" /> : <Text style={styles.goText}>Szukaj</Text>}
      </Pressable>
    </View>
  );
}

const CORNER = 34;

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  center: { textAlign: 'center' },

  modes: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    borderWidth: 1,
    columnGap: 4,
    flexDirection: 'row',
    padding: 4,
  },
  mode: { alignItems: 'center', borderRadius: 16, flex: 1, gap: 3, height: 52, justifyContent: 'center' },
  modeOn: { backgroundColor: '#152014', borderColor: LIME, borderWidth: 1.5 },
  modeLabel: { color: '#8A948C', fontSize: 10.5, fontWeight: '800' },
  modeLabelOn: { color: '#F5F7F2' },

  search: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: 'rgba(163,230,53,0.35)',
    borderRadius: 18,
    borderWidth: 1,
    columnGap: 10,
    flexDirection: 'row',
    height: 54,
    paddingLeft: 14,
    paddingRight: 6,
  },
  searchInput: { color: '#F5F7F2', flex: 1, fontSize: 15, fontWeight: '600', height: '100%', minWidth: 0 },
  searchSpinner: { marginRight: 4 },
  scanButton: { alignItems: 'center', borderRadius: 14, height: 42, justifyContent: 'center', width: 42 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipText: { color: '#9AA69F', fontSize: 11, fontWeight: '700' },
  chipTip: { backgroundColor: 'rgba(163,230,53,0.07)', borderColor: 'rgba(163,230,53,0.2)', borderRadius: 10, paddingVertical: 5 },
  chipTipText: { color: '#C9D1CB', fontWeight: '800' },

  eyebrow: { color: LIME, fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },

  foodList: { paddingHorizontal: 12, paddingVertical: 4 },
  row: {
    alignItems: 'center',
    borderBottomColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1,
    columnGap: 11,
    flexDirection: 'row',
    paddingVertical: 9,
  },
  rowLast: { borderBottomWidth: 0 },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { color: '#F5F7F2', fontSize: 13.5, fontWeight: '800' },
  rowMeta: { alignItems: 'center', columnGap: 4, flexDirection: 'row', marginTop: 3, overflow: 'hidden' },
  src: { borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 },
  srcOwn: { backgroundColor: 'rgba(163,230,53,0.12)' },
  srcOff: { backgroundColor: 'rgba(96,165,250,0.12)' },
  srcText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  srcOwnText: { color: '#D9F99D' },
  srcOffText: { color: '#93C5FD' },
  rowMacros: { color: '#7F8983', flexShrink: 1, fontSize: 10, fontWeight: '800' },
  rowKcal: { alignItems: 'flex-end' },
  rowKcalValue: { color: LIME, fontSize: 15, fontWeight: '900' },
  rowKcalUnit: { color: '#5F6962', fontSize: 9.5, fontWeight: '800' },
  quickAdd: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: 15,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },

  ownAdd: {
    alignItems: 'center',
    borderColor: 'rgba(163,230,53,0.3)',
    borderRadius: 18,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    columnGap: 12,
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  ownAddTitle: { color: '#D9F99D', fontSize: 13.5, fontWeight: '900' },
  ownAddHint: { color: '#7F8983', fontSize: 11.5 },
  footer: { color: '#4B544D', fontSize: 10.5, textAlign: 'center' },

  viewfinder: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 26,
    borderWidth: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  corner: { borderColor: LIME, height: CORNER, position: 'absolute', width: CORNER },
  c1: { borderLeftWidth: 3, borderTopLeftRadius: 14, borderTopWidth: 3, left: 18, top: 18 },
  c2: { borderRightWidth: 3, borderTopRightRadius: 14, borderTopWidth: 3, right: 18, top: 18 },
  c3: { borderBottomLeftRadius: 14, borderBottomWidth: 3, borderLeftWidth: 3, bottom: 18, left: 18 },
  c4: { borderBottomRightRadius: 14, borderBottomWidth: 3, borderRightWidth: 3, bottom: 18, right: 18 },
  laser: { height: 2, left: 34, position: 'absolute', right: 34 },
  vfContent: { alignItems: 'center', gap: 8, paddingHorizontal: 30 },
  vfTitle: { color: '#F5F7F2', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  vfText: { color: '#8A948C', fontSize: 12, lineHeight: 17, maxWidth: 230, textAlign: 'center' },

  pillWrap: { borderRadius: 22, marginTop: 4 },
  pill: { alignItems: 'center', borderRadius: 22, columnGap: 8, flexDirection: 'row', height: 44, paddingHorizontal: 18 },
  pillText: { color: DARK, fontSize: 14, fontWeight: '900' },

  shutterRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 10, paddingVertical: 2 },
  side: { alignItems: 'center', gap: 5, width: 70 },
  sideButton: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  sideLabel: { color: '#8A948C', fontSize: 10.5, fontWeight: '800' },
  shutter: { borderColor: LIME, borderRadius: 38, borderWidth: 3, height: 76, padding: 5, width: 76 },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  shutterCore: { alignItems: 'center', borderRadius: 30, flex: 1, justifyContent: 'center' },

  privacy: {
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    borderWidth: 1,
    columnGap: 10,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  privacyText: { color: '#8A948C', flex: 1, fontSize: 11.5, lineHeight: 16 },

  stepHead: { alignItems: 'center', columnGap: 10, flexDirection: 'row' },
  stepNumber: {
    alignItems: 'center',
    backgroundColor: '#0A0D0B',
    borderColor: 'rgba(163,230,53,0.45)',
    borderRadius: 8,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  stepNumberText: { color: LIME, fontSize: 12, fontWeight: '900' },
  stepTitle: { color: '#F5F7F2', fontSize: 15, fontWeight: '900' },
  stepNote: { color: '#5F6962', fontSize: 11, fontWeight: '800', marginLeft: 'auto' },

  two: { columnGap: 8, flexDirection: 'row' },
  tile: {
    alignItems: 'center',
    backgroundColor: '#0C0F0D',
    borderColor: 'rgba(163,230,53,0.25)',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  tileIcon: { alignItems: 'center', borderRadius: 15, height: 44, justifyContent: 'center', width: 44 },
  tileIconGhost: { backgroundColor: '#0A0D0B', borderColor: 'rgba(163,230,53,0.45)', borderWidth: 1 },
  tileText: { color: '#F5F7F2', fontSize: 13, fontWeight: '900' },

  describeWrap: { gap: 4 },
  describe: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    borderWidth: 1,
    color: '#F5F7F2',
    fontSize: 14,
    lineHeight: 20,
    minHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  describeFocused: { borderColor: 'rgba(163,230,53,0.35)' },
  count: { color: '#5F6962', fontSize: 10.5, textAlign: 'right' },

  flow: {
    alignItems: 'center',
    backgroundColor: 'rgba(163,230,53,0.05)',
    borderColor: 'rgba(163,230,53,0.18)',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  flowPart: { alignItems: 'center', flex: 1, flexDirection: 'row' },
  flowItem: { alignItems: 'center', flex: 1 },
  flowEmoji: { fontSize: 17 },
  flowLabel: { color: '#8A948C', fontSize: 10.5, fontWeight: '800' },
  flowArrow: { color: LIME, fontSize: 13, fontWeight: '900' },

  primaryWrap: { borderRadius: 28 },
  primaryPressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  primary: { alignItems: 'center', borderRadius: 28, columnGap: 8, flexDirection: 'row', height: 56, justifyContent: 'center' },
  primaryText: { color: DARK, fontSize: 16, fontWeight: '900' },
  primaryTextOff: { color: '#6B756D' },
  muted: { color: '#7F8983', fontSize: 12, lineHeight: 17 },

  or: { alignItems: 'center', columnGap: 10, flexDirection: 'row' },
  orLine: { backgroundColor: 'rgba(255,255,255,0.08)', flex: 1, height: 1 },
  orText: { color: '#5F6962', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  manual: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    borderWidth: 1,
    columnGap: 8,
    flexDirection: 'row',
    height: 52,
    paddingLeft: 14,
    paddingRight: 6,
  },
  manualInput: { color: '#F5F7F2', flex: 1, fontSize: 15, fontWeight: '600', height: '100%', letterSpacing: 1, minWidth: 0 },
  go: {
    alignItems: 'center',
    backgroundColor: '#152014',
    borderColor: 'rgba(163,230,53,0.5)',
    borderRadius: 14,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  goText: { color: '#D9F99D', fontSize: 13, fontWeight: '900' },
});

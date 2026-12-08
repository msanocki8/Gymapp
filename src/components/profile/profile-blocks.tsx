import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { ObsidianCard } from '@/components/obsidian-card';

const LIME = '#A3E635';
const GREEN_LIP = '#3f7a0f';

/** ObsidianCard standing on a Duolingo-style lip (black, or green when highlighted). */
export function LipCard({
  children,
  highlighted = false,
  radius = 22,
  style,
  contentStyle,
}: PropsWithChildren<{
  highlighted?: boolean;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}>) {
  return (
    <View style={[{ borderRadius: radius, paddingBottom: 5, backgroundColor: highlighted ? GREEN_LIP : '#000' }, style]}>
      <ObsidianCard radius={radius} highlighted={highlighted} contentStyle={contentStyle}>
        {children}
      </ObsidianCard>
    </View>
  );
}

/** "TWOJE PLANY · 4 / Zapisane treningi" – the same section header as on "Wybierz trening". */
export function SectionHeader({
  eyebrow,
  title,
  soon = false,
  right,
}: {
  eyebrow: string;
  title: string;
  soon?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.eyebrowRow}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          {soon ? <SoonBadge /> : null}
        </View>
        <Text style={styles.sectionTitle} numberOfLines={1}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

export function SoonBadge() {
  return (
    <View style={styles.soon}>
      <Text style={styles.soonText}>WKRÓTCE</Text>
    </View>
  );
}

export function OutlinePill({
  label,
  icon,
  onPress,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  icon?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.outlinePill, disabled && { opacity: 0.55 }, pressed && styles.pressed]}>
      {icon}
      <Text style={styles.outlinePillText}>{label}</Text>
    </Pressable>
  );
}

/** Lime gradient pill with a green lip – sinks into the lip when pressed. */
export function GradientButton({
  label,
  icon,
  onPress,
  disabled = false,
  height = 48,
}: {
  label: string;
  icon?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  height?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ borderRadius: 999, backgroundColor: GREEN_LIP, opacity: disabled ? 0.5 : 1 }}>
      {({ pressed }) => (
        <LinearGradient
          colors={['#22C55E', LIME]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.gradientButton, { height, transform: [{ translateY: pressed ? 4 : 0 }], marginBottom: pressed ? 0 : 4 }]}>
          {icon}
          <Text style={styles.gradientButtonText}>{label}</Text>
        </LinearGradient>
      )}
    </Pressable>
  );
}

export function Toggle({
  value,
  onChange,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={[styles.toggle, value ? styles.toggleOn : styles.toggleOff]}>
      {value ? (
        <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      ) : null}
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 10 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 3 },
  eyebrow: { color: LIME, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  sectionTitle: { color: '#F5F7F2', fontSize: 19, fontWeight: '900' },
  soon: { borderWidth: 1, borderColor: 'rgba(163,230,53,0.4)', borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 },
  soonText: { color: '#BEF264', fontSize: 8.5, fontWeight: '900', letterSpacing: 0.8 },
  outlinePill: {
    height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#0B0D0B',
    borderWidth: 1, borderColor: 'rgba(163,230,53,0.4)', flexDirection: 'row', alignItems: 'center', gap: 6,
    borderBottomWidth: 3, borderBottomColor: '#000',
  },
  outlinePillText: { color: '#BEF264', fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.75 },
  gradientButton: { borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  gradientButtonText: { color: '#04210F', fontSize: 15, fontWeight: '900' },
  toggle: { width: 46, height: 28, borderRadius: 14, overflow: 'hidden', justifyContent: 'center' },
  toggleOn: { borderBottomWidth: 2, borderBottomColor: GREEN_LIP },
  toggleOff: { backgroundColor: '#303A32' },
  knob: { width: 22, height: 22, borderRadius: 11 },
  knobOn: { backgroundColor: '#06210D', alignSelf: 'flex-end', marginRight: 3 },
  knobOff: { backgroundColor: '#AAB3BD', marginLeft: 3 },
});

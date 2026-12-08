/**
 * Konfiguracja startowa – wariant B z podglad-konfiguracja.html.
 * Cztery kroki leżą jeden pod drugim na jednej „taśmie”; „Dalej” zjeżdża w dół o wysokość ekranu,
 * „Wstecz” wraca w górę. Nagłówek (logo + pasek postępu + pigułki odpowiedzi) stoi w miejscu,
 * tło przesuwa się wolniej (paralaksa), a po lewej rośnie limonkowa linia.
 *
 * Komponent nic nie zapisuje: zwraca odpowiedzi w onFinish, zapis zostaje w ekranie, który go używa.
 */
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { AmbientBackground } from '@/components/ambient-background';
import { GymFlame, GymLogoTile } from '@/components/gym-flame';
import { ObsidianCard } from '@/components/obsidian-card';
import { PlanSetKeypad } from '@/components/plan-set-keypad';
import { calculateTargets } from '@/lib/nutrition';
import {
  ACTIVITY_OPTIONS,
  BODY_LIMITS,
  DEFAULT_ANSWERS,
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  ONBOARDING_STEPS,
  PLACE_OPTIONS,
  answerCrumbs,
  bumpBodyValue,
  formatBodyValue,
  goalLabel,
  placeLabel,
  toDietProfile,
  weeklyHint,
} from '@/lib/onboarding-answers';
import type { BodyField, OnboardingAnswers, TrainingGoal } from '@/lib/onboarding-answers';

const LIME = '#A3E635';
const GREEN = '#22C55E';
const TEXT = '#F4F7F5';
const SUB = '#9AA59E';
const MUTE = '#5F6A63';
const BG = '#050706';

const SLIDE_MS = 850;
const SLIDE_EASING = Easing.bezier(0.65, 0, 0.25, 1);
const HEADER_BODY = 104; // logo + pasek postępu + pigułki, bez safe area
const PARALLAX = 60;
const BODY_FIELDS = [
  { field: 'age', label: 'WIEK', unit: '' },
  { field: 'heightCm', label: 'WZROST', unit: 'cm' },
  { field: 'weightKg', label: 'WAGA', unit: 'kg' },
] as const;
type BodyCounter = (typeof BODY_FIELDS)[number];

type Props = {
  initialAnswers?: Partial<OnboardingAnswers>;
  initialStep?: number;
  /** Zapis odpowiedzi (profil, cel tygodniowy, dieta) – robi go ekran-rodzic. */
  onFinish: (answers: OnboardingAnswers) => void | Promise<void>;
  /** „Pomiń konfigurację” w nagłówku. */
  onSkipAll: () => void;
};

function tap(kind: 'select' | 'step') {
  if (Platform.OS === 'web') return;
  if (kind === 'select') void Haptics.selectionAsync();
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export function OnboardingFlow({ initialAnswers, initialStep = 0, onFinish, onSkipAll }: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const blurTarget = useRef<ComponentRef<typeof View>>(null);

  const [answers, setAnswers] = useState<OnboardingAnswers>({ ...DEFAULT_ANSWERS, ...initialAnswers });
  const [step, setStep] = useState(initialStep);
  const [pageHeight, setPageHeight] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bodyEditor, setBodyEditor] = useState<BodyCounter | null>(null);
  const [bodyDraft, setBodyDraft] = useState('');
  const [bodyError, setBodyError] = useState<string | null>(null);

  const progress = useSharedValue(initialStep);
  const page = useSharedValue(0);

  useEffect(() => {
    progress.value = reduceMotion
      ? step
      : withTiming(step, { duration: SLIDE_MS, easing: SLIDE_EASING });
  }, [progress, reduceMotion, step]);

  const onViewportLayout = (event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setPageHeight(height);
    page.value = height;
  };

  const go = (next: number) => {
    const target = Math.max(0, Math.min(ONBOARDING_STEPS - 1, next));
    if (target === step) return;
    tap('step');
    setError(null);
    setStep(target);
  };

  const update = (patch: Partial<OnboardingAnswers>) => {
    tap('select');
    setAnswers((current) => ({ ...current, ...patch }));
  };

  const editBody = (counter: BodyCounter) => {
    tap('select');
    setBodyDraft(String(answers[counter.field]));
    setBodyError(null);
    setBodyEditor(counter);
  };

  const closeBodyEditor = () => setBodyEditor(null);

  const saveBody = () => {
    if (!bodyEditor) return;
    const { field } = bodyEditor;
    const { min, max } = BODY_LIMITS[field];
    const value = Number(bodyDraft);
    if (!Number.isFinite(value) || value < min || value > max) {
      setBodyError(`Wpisz wartość od ${min} do ${max}.`);
      return;
    }
    update({ [field]: value, bodyDataProvided: true });
    closeBodyEditor();
  };

  const finish = async () => {
    if (saving) return;
    tap('step');
    setSaving(true);
    setError(null);
    try {
      await onFinish(answers);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nie udało się zapisać konfiguracji.');
    } finally {
      setSaving(false);
    }
  };

  const skipAll = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSkipAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Nie udało się pominąć konfiguracji.');
    } finally {
      setSaving(false);
    }
  };

  const tapeStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * page.value }],
  }));
  const ambientStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * PARALLAX }],
  }));
  const railStyle = useAnimatedStyle(() => ({
    height: `${(progress.value / (ONBOARDING_STEPS - 1)) * 100}%` as `${number}%`,
  }));

  const headerHeight = insets.top + HEADER_BODY;
  const crumbs = answerCrumbs(answers, step);

  const pageProps = { index: 0, progress, headerHeight, bottomInset: insets.bottom, pageHeight, active: step };

  return (
    <View style={styles.root}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: -PARALLAX, bottom: -PARALLAX * ONBOARDING_STEPS }, ambientStyle]}>
        <AmbientBackground blurTarget={blurTarget} />
      </Animated.View>

      <View style={styles.viewport} onLayout={onViewportLayout}>
        {pageHeight > 0 ? (
          <Animated.View style={tapeStyle}>
            {/* KROK 1 */}
            <StepPage {...pageProps} index={0}
              title={'Co chcesz\nosiągnąć?'}
              lead="Wybierz główny cel – dopasujemy do niego plan i kalorie."
              footer={<StepFooter cta="Dalej" onCta={() => go(1)} />}>
              <ObsidianCard contentStyle={styles.cardBody}>
                <Text style={styles.label}>GŁÓWNY CEL</Text>
                <View style={styles.goalGrid}>
                  {GOAL_OPTIONS.map((option) => (
                    <GoalTile
                      key={option.key}
                      goal={option.key}
                      label={option.label}
                      caption={option.caption}
                      wide={option.key === 'consistency'}
                      selected={answers.goal === option.key}
                      onPress={() => update({ goal: option.key })}
                    />
                  ))}
                </View>
              </ObsidianCard>
            </StepPage>

            {/* KROK 2 */}
            <StepPage {...pageProps} index={1}
              title={'Jak chcesz\ntrenować?'}
              lead="Dopasujemy tygodniowy cel do doświadczenia i miejsca."
              footer={<StepFooter cta="Dalej" onCta={() => go(2)} onBack={() => go(0)} />}>
              <ObsidianCard contentStyle={styles.cardBody}>
                <Text style={styles.label}>DOŚWIADCZENIE</Text>
                <Segmented
                  options={EXPERIENCE_OPTIONS}
                  value={answers.experience}
                  onChange={(experience) => update({ experience })}
                />
                <Text style={[styles.label, styles.labelGap]}>MIEJSCE TRENINGU</Text>
                <Segmented
                  options={PLACE_OPTIONS}
                  value={answers.place}
                  onChange={(place) => update({ place })}
                />
                <Text style={[styles.label, styles.labelGap]}>TRENINGI W TYGODNIU</Text>
                <View style={styles.days}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <DayButton
                      key={n}
                      value={n}
                      selected={answers.workoutsPerWeek === n}
                      onPress={() => update({ workoutsPerWeek: n })}
                    />
                  ))}
                </View>
                <Text style={styles.daysHint}>
                  <Text style={styles.daysHintStrong}>{answers.workoutsPerWeek}× w tygodniu</Text>
                  {` · ${weeklyHint(answers.workoutsPerWeek)}`}
                </Text>
              </ObsidianCard>
            </StepPage>

            {/* KROK 3 */}
            <StepPage {...pageProps} index={2}
              title="Twoje dane"
              lead="Policzymy z nich cel kalorii i makro. Możesz pominąć."
              footer={(
                <StepFooter
                  cta="Dalej"
                  onCta={() => { setAnswers((a) => ({ ...a, bodyDataProvided: true })); go(3); }}
                  onBack={() => go(1)}
                  onSkip={() => { setAnswers((a) => ({ ...a, bodyDataProvided: false })); go(3); }}
                />
              )}>
              <ObsidianCard contentStyle={styles.cardBodyTight}>
                <Segmented
                  options={[{ key: 'male', label: 'Mężczyzna' }, { key: 'female', label: 'Kobieta' }] as const}
                  value={answers.sex}
                  onChange={(sex) => update({ sex, bodyDataProvided: true })}
                />
                <View style={styles.counters}>
                  {BODY_FIELDS.map((counter) => (
                    <Counter key={counter.field} {...counter} answers={answers} onChange={update} onEdit={() => editBody(counter)} />
                  ))}
                </View>
              </ObsidianCard>
              <Text style={[styles.label, styles.labelLime, styles.activityLabel]}>AKTYWNOŚĆ</Text>
              <View style={styles.activities}>
                {ACTIVITY_OPTIONS.map((option) => (
                  <ActivityRow
                    key={option.key}
                    label={option.label}
                    caption={option.caption}
                    factor={option.factor}
                    bars={option.bars}
                    planHint={option.key === suggestedActivity(answers.workoutsPerWeek)}
                    selected={answers.activity === option.key}
                    onPress={() => update({ activity: option.key, bodyDataProvided: true })}
                  />
                ))}
              </View>
            </StepPage>

            {/* KROK 4 – podsumowanie [założenie: treść kroku 4 nie była znana] */}
            <StepPage {...pageProps} index={3}
              title={'Gotowe!\nTwój start'}
              lead="Wszystko zmienisz później w Profilu i w „Twój cel”."
              footer={(
                <StepFooter
                  cta={saving ? 'Zapisuję…' : 'Zaczynamy'}
                  ctaIcon="play"
                  disabled={saving}
                  onCta={finish}
                  onBack={() => go(2)}
                  error={error}
                />
              )}>
              <SummaryHero answers={answers} />
              <View style={styles.summaryRow}>
                <SummaryItem title="CEL" value={goalLabel(answers.goal)} onEdit={() => go(0)} />
                <SummaryItem
                  title="TYDZIEŃ"
                  value={`${answers.workoutsPerWeek}× · ${placeLabel(answers.place)}`}
                  onEdit={() => go(1)}
                />
              </View>
            </StepPage>
          </Animated.View>
        ) : null}
      </View>

      {/* Linia po lewej – oś jednej długiej strony */}
      <View pointerEvents="none" style={[styles.rail, { top: headerHeight + 8, bottom: insets.bottom + 24 }]}>
        <Animated.View style={[styles.railFillWrap, railStyle]}>
          <LinearGradient colors={[LIME, 'rgba(163,230,53,0)']} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>

      {/* Stały nagłówek */}
      <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <LinearGradient
          pointerEvents="none"
          colors={[BG, BG, 'rgba(5,7,6,0)']}
          locations={[0, 0.78, 1]}
          style={[StyleSheet.absoluteFill, { bottom: -28 }]}
        />
        <View style={styles.brandRow}>
          <View style={styles.brand}>
            <GymLogoTile size={30} />
            <Text style={styles.brandText}>
              gym <Text style={styles.brandLime}>log</Text>
            </Text>
          </View>
          <Pressable onPress={() => { void skipAll(); }} hitSlop={10} disabled={saving} accessibilityRole="button">
            <Text style={styles.skipAll}>{saving ? 'Zapisuję…' : 'Pomiń konfigurację'}</Text>
          </Pressable>
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.stepText}>{`KROK ${step + 1} Z ${ONBOARDING_STEPS}`}</Text>
          <View style={styles.segments}>
            {Array.from({ length: ONBOARDING_STEPS }, (_, k) => (
              <Segment key={k} index={k} progress={progress} />
            ))}
          </View>
        </View>
        <View style={styles.crumbs}>
          {crumbs.map((crumb) => (
            <Crumb key={`${crumb.step}-${crumb.label}`} label={crumb.label} onPress={() => go(crumb.step)} />
          ))}
        </View>
      </View>
      {bodyEditor ? (
        <Modal transparent animationType="fade" onRequestClose={closeBodyEditor}>
          <View style={styles.keypadOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Anuluj edycję"
              onPress={closeBodyEditor}
            />
            <View style={styles.keypadSheet}>
              <PlanSetKeypad
                target={{
                  key: bodyEditor.field,
                  label: bodyEditor.label,
                  unit: bodyEditor.unit,
                  step: BODY_LIMITS[bodyEditor.field].step,
                  decimalPlaces: bodyEditor.field === 'weightKg' ? 1 : 0,
                }}
                value={bodyDraft}
                onChange={(value) => {
                  setBodyDraft(value);
                  setBodyError(null);
                }}
                onDone={saveBody}
                error={bodyError}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function suggestedActivity(workoutsPerWeek: number) {
  if (workoutsPerWeek <= 2) return 'light';
  if (workoutsPerWeek <= 4) return 'moderate';
  if (workoutsPerWeek <= 6) return 'active';
  return 'very_active';
}

/* ---------- strona taśmy ---------- */

function StepPage({
  index,
  active,
  progress,
  pageHeight,
  headerHeight,
  bottomInset,
  title,
  lead,
  footer,
  children,
}: {
  index: number;
  active: number;
  progress: SharedValue<number>;
  pageHeight: number;
  headerHeight: number;
  bottomInset: number;
  title: string;
  lead: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  const isCurrent = active === index;

  const pageStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [index - 1, index, index + 1], [0.35, 1, 0.28], Extrapolation.CLAMP),
  }));

  return (
    <Animated.View
      style={[{ height: pageHeight }, pageStyle]}
      pointerEvents={isCurrent ? 'auto' : 'none'}
      accessibilityElementsHidden={!isCurrent}
      importantForAccessibility={isCurrent ? 'auto' : 'no-hide-descendants'}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.pageContent,
          { minHeight: pageHeight, paddingTop: headerHeight + 22, paddingBottom: bottomInset + 22 },
        ]}>
        <View pointerEvents="none" style={[styles.bigNumber, { top: headerHeight - 4 }]}>
          <Svg width={120} height={92}>
            <SvgText
              x={118}
              y={80}
              textAnchor="end"
              fontSize={88}
              fontWeight="900"
              fill="none"
              stroke="rgba(163,230,53,0.16)"
              strokeWidth={1}>
              {`0${index + 1}`}
            </SvgText>
          </Svg>
        </View>
        <Rise progress={progress} index={index} order={0}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.lead}>{lead}</Text>
        </Rise>
        <Rise progress={progress} index={index} order={1}>{children}</Rise>
        <View style={styles.grow} />
        <Rise progress={progress} index={index} order={2}>{footer}</Rise>
      </ScrollView>
    </Animated.View>
  );
}

/** Elementy nowego kroku dojeżdżają na miejsce jeden po drugim (dalsze = dłuższa droga). */
function Rise({ progress, index, order, children }: {
  progress: SharedValue<number>;
  index: number;
  order: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{
      translateY: interpolate(progress.value, [index - 1, index], [26 + order * 18, 0], Extrapolation.CLAMP),
    }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/* ---------- nagłówek ---------- */

function Segment({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    width: `${index === 0 ? 100 : interpolate(progress.value, [index - 0.82, index], [0, 100], Extrapolation.CLAMP)}%` as `${number}%`,
  }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, style]}>
        <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

function Crumb({ label, onPress }: { label: string; onPress: () => void }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = withTiming(1, { duration: 450, easing: SLIDE_EASING });
  }, [shown]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * -8 }, { scale: 0.9 + shown.value * 0.1 }],
  }));
  return (
    <Animated.View style={style}>
      <Pressable onPress={onPress} style={styles.crumb} accessibilityRole="button" accessibilityLabel={`Wróć do: ${label}`}>
        <Text numberOfLines={1} style={styles.crumbText}>{`✓ ${label}`}</Text>
      </Pressable>
    </Animated.View>
  );
}

/* ---------- stopka kroku ---------- */

function StepFooter({ cta, ctaIcon = 'down', onCta, onBack, onSkip, disabled = false, error }: {
  cta: string;
  ctaIcon?: 'down' | 'play';
  onCta: () => void;
  onBack?: () => void;
  onSkip?: () => void;
  disabled?: boolean;
  error?: string | null;
}) {
  return (
    <View>
      <PrimaryButton label={cta} icon={ctaIcon} onPress={onCta} disabled={disabled} />
      {error ? <Text accessibilityRole="alert" style={styles.footerError}>{error}</Text> : null}
      <View style={[styles.under, onSkip ? styles.underSplit : null]}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={10} style={styles.back} accessibilityRole="button">
            <Svg width={12} height={12} viewBox="0 0 12 12">
              <Path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" stroke={SUB} strokeWidth={1.8} fill="none" strokeLinecap="round" />
            </Svg>
            <Text style={styles.backText}>Wstecz</Text>
          </Pressable>
        ) : null}
        {onSkip ? (
          <Pressable onPress={onSkip} hitSlop={10} accessibilityRole="button">
            <Text style={styles.backText}>Pomiń ten krok</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PrimaryButton({ label, icon, onPress, disabled }: {
  label: string;
  icon: 'down' | 'play';
  onPress: () => void;
  disabled: boolean;
}) {
  const nudge = useSharedValue(0);
  useEffect(() => {
    if (icon !== 'down') return;
    nudge.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
    );
  }, [icon, nudge]);
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -2 + nudge.value * 5 }] }));

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.ctaShadow, pressed && styles.ctaPressed, disabled && styles.ctaDisabled]}>
      <LinearGradient colors={[GREEN, LIME]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.cta}>
        <Text style={styles.ctaText}>{label}</Text>
        <View style={styles.ctaArrow}>
          <Animated.View style={arrowStyle}>
            <Svg width={16} height={16} viewBox="0 0 16 16">
              {icon === 'down' ? (
                <Path d="M8 2v11M3 8.5 8 13.5l5-5" stroke="#061006" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <Path d="M5 3l7 5-7 5z" fill="#061006" />
              )}
            </Svg>
          </Animated.View>
        </View>
        <View pointerEvents="none" style={styles.ctaLip} />
      </LinearGradient>
    </Pressable>
  );
}

/* ---------- elementy kroków ---------- */

function GoalTile({ goal, label, caption, wide, selected, onPress }: {
  goal: TrainingGoal;
  label: string;
  caption: string;
  wide: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const body = (
    <>
      <View style={[styles.goalIcon, selected && styles.goalIconSelected, wide && styles.goalIconWide]}>
        <GoalIcon goal={goal} />
      </View>
      <View style={wide ? styles.flex : null}>
        <Text style={styles.goalLabel}>{label}</Text>
        <Text style={styles.goalCaption}>{caption}</Text>
      </View>
    </>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.goalTileWrap, wide && styles.goalTileWide, pressed && styles.pressed]}>
      <View style={[styles.goalTile, wide && styles.goalTileRow, selected && styles.optionSelected]}>
        {selected ? (
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(163,230,53,0.10)', 'rgba(34,197,94,0.04)']}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {body}
        <CheckDot selected={selected} />
      </View>
    </Pressable>
  );
}

function CheckDot({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.check, selected && styles.checkOn]}>
      {selected ? (
        <Svg width={10} height={10} viewBox="0 0 10 10">
          <Path d="M2 5.2 4.1 7.3 8 3" stroke="#071006" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

function GoalIcon({ goal }: { goal: TrainingGoal }) {
  const stroke = { stroke: LIME, strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  if (goal === 'fat_loss') return <GymFlame size={18} />;
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      {goal === 'muscle' ? (
        <>
          <Line x1={5} y1={9} x2={13} y2={9} {...stroke} />
          <Rect x={2.5} y={5.5} width={2.5} height={7} rx={1} {...stroke} />
          <Rect x={13} y={5.5} width={2.5} height={7} rx={1} {...stroke} />
        </>
      ) : null}
      {goal === 'strength' ? (
        <>
          <Line x1={1.5} y1={9} x2={16.5} y2={9} {...stroke} />
          <Rect x={3.5} y={4} width={2.4} height={10} rx={1} {...stroke} />
          <Rect x={12.1} y={4} width={2.4} height={10} rx={1} {...stroke} />
        </>
      ) : null}
      {goal === 'condition' ? <Path d="M10 1.8 4 10h4.5L7.5 16.2 14 8H9.5z" {...stroke} /> : null}
      {goal === 'consistency' ? (
        <>
          <Rect x={2.5} y={3.5} width={13} height={12} rx={2.5} {...stroke} />
          <Line x1={2.5} y1={7.5} x2={15.5} y2={7.5} {...stroke} />
          <Line x1={6} y1={2} x2={6} y2={4.5} {...stroke} />
          <Line x1={12} y1={2} x2={12} y2={4.5} {...stroke} />
          <Circle cx={9} cy={11.5} r={1.2} fill={LIME} />
        </>
      ) : null}
    </Svg>
  );
}

function Segmented<K extends string>({ options, value, onChange }: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={[styles.segmentedItem, selected && styles.segmentedItemOn]}>
            {selected ? (
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(163,230,53,0.18)', 'rgba(34,197,94,0.08)']}
                style={[StyleSheet.absoluteFill, styles.segmentedFill]}
              />
            ) : null}
            <Text numberOfLines={1} style={[styles.segmentedText, selected && styles.segmentedTextOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function DayButton({ value, selected, onPress }: { value: number; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${value} treningi w tygodniu`}
      style={({ pressed }) => [styles.dayWrap, pressed && styles.pressed]}>
      {selected ? (
        <LinearGradient colors={[GREEN, LIME]} style={[styles.day, styles.dayOn]}>
          <Text style={[styles.dayText, styles.dayTextOn]}>{value}</Text>
        </LinearGradient>
      ) : (
        <View style={styles.day}>
          <Text style={styles.dayText}>{value}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Counter({ field, label, unit, answers, onChange, onEdit }: {
  field: BodyField;
  label: string;
  unit?: string;
  answers: OnboardingAnswers;
  onChange: (patch: Partial<OnboardingAnswers>) => void;
  onEdit: () => void;
}) {
  const value = answers[field];
  const bump = (direction: 1 | -1) =>
    onChange({ [field]: bumpBodyValue(field, value, direction), bodyDataProvided: true } as Partial<OnboardingAnswers>);
  return (
    <View style={styles.counter}>
      <Text style={styles.counterLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edytuj ${label.toLowerCase()}, ${formatBodyValue(field, value)} ${unit ?? ''}`.trim()}
        onPress={onEdit}
        style={({ pressed }) => [styles.counterEdit, pressed && styles.counterButtonPressed]}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.counterValue}>
          {formatBodyValue(field, value)}
          {unit ? <Text style={styles.counterUnit}>{` ${unit}`}</Text> : null}
        </Text>
      </Pressable>
      <View style={styles.counterButtons}>
        <CounterButton sign="−" label={`${label} mniej`} onPress={() => bump(-1)} />
        <CounterButton sign="+" label={`${label} więcej`} onPress={() => bump(1)} />
      </View>
    </View>
  );
}

function CounterButton({ sign, label, onPress }: { sign: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.counterButton, pressed && styles.counterButtonPressed]}>
      <Text style={styles.counterSign}>{sign}</Text>
    </Pressable>
  );
}

function ActivityRow({ label, caption, factor, bars, planHint, selected, onPress }: {
  label: string;
  caption: string;
  factor: number;
  bars: number;
  planHint: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.activity, selected && styles.optionSelected, pressed && styles.pressed]}>
      <View style={styles.activityBars}>
        {[4, 7, 10, 13, 16].map((height, k) => (
          <View key={height} style={[styles.activityBar, { height }, k < bars && styles.activityBarOn]} />
        ))}
      </View>
      <View style={styles.flex}>
        <View style={styles.activityTitleRow}>
          <Text style={styles.activityTitle}>{label}</Text>
          {planHint ? <Text style={styles.tag}>TWÓJ PLAN</Text> : null}
        </View>
        <Text style={styles.activityCaption}>{caption}</Text>
      </View>
      <Text style={[styles.activityFactor, selected && styles.activityFactorOn]}>
        {`×${String(factor).replace('.', ',')}`}
      </Text>
    </Pressable>
  );
}

function SummaryHero({ answers }: { answers: OnboardingAnswers }) {
  const targets = useMemo(() => calculateTargets(toDietProfile(answers)), [answers]);
  return (
    <LinearGradient colors={['rgba(163,230,53,0.12)', 'rgba(163,230,53,0.55)']} style={styles.heroEdge}>
      <LinearGradient colors={['#0E110F', '#0E110F', '#0A5C24']} locations={[0, 0.3, 1]} style={styles.hero}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id="onboardingHeroGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={LIME} stopOpacity={0.45} />
                <Stop offset="1" stopColor={LIME} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={50} cy={104} rx={46} ry={30} fill="url(#onboardingHeroGlow)" />
          </Svg>
        </View>
        <Text style={styles.heroLabel}>TWÓJ CEL DZIENNY</Text>
        {answers.bodyDataProvided ? (
          <>
            <Text style={styles.heroValue}>
              {targets.kcal.toLocaleString('pl-PL')}
              <Text style={styles.heroUnit}> kcal</Text>
            </Text>
            <View style={styles.heroMacros}>
              <HeroMacro label="Białko" value={targets.protein} />
              <HeroMacro label="Węgle" value={targets.carbs} />
              <HeroMacro label="Tłuszcz" value={targets.fat} />
            </View>
          </>
        ) : (
          <Text style={styles.heroEmpty}>Cel kalorii ustawisz później w zakładce Dieta.</Text>
        )}
      </LinearGradient>
    </LinearGradient>
  );
}

function HeroMacro({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.heroMacro}>
      <Text style={styles.heroMacroLabel}>{label}</Text>
      <Text style={styles.heroMacroValue}>{`${Math.round(value)} g`}</Text>
    </View>
  );
}

function SummaryItem({ title, value, onEdit }: { title: string; value: string; onEdit: () => void }) {
  return (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${title}: ${value}, zmień`} style={styles.summaryItem}>
      <Text style={styles.summaryTitle}>{title}</Text>
      <Text numberOfLines={1} style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryEdit}>zmień ↑</Text>
    </Pressable>
  );
}

/* ---------- style ---------- */

const optionBase = {
  backgroundColor: 'rgba(255,255,255,0.035)',
  borderColor: 'rgba(255,255,255,0.07)',
  borderWidth: 1,
} as const;

const styles = StyleSheet.create({
  root: { backgroundColor: BG, flex: 1, overflow: 'hidden' },
  viewport: { flex: 1, overflow: 'hidden' },
  flex: { flex: 1 },
  grow: { flexGrow: 1, minHeight: 18 },
  pressed: { transform: [{ scale: 0.97 }] },

  header: { left: 0, paddingHorizontal: 22, position: 'absolute', right: 0, top: 0 },
  brandRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  brand: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  brandText: { color: TEXT, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  brandLime: { color: LIME },
  skipAll: { color: SUB, fontSize: 13 },
  footerError: { color: '#FCA5A5', fontSize: 12, marginTop: 10, textAlign: 'center' },
  progressRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  stepText: { color: LIME, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, width: 86 },
  segments: { flex: 1, flexDirection: 'row', gap: 5 },
  segment: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, flex: 1, height: 5, overflow: 'hidden' },
  segmentFill: { borderRadius: 3, height: '100%', overflow: 'hidden' },
  crumbs: { flexDirection: 'row', gap: 6, height: 24, marginTop: 9, overflow: 'hidden' },
  crumb: {
    backgroundColor: 'rgba(163,230,53,0.08)',
    borderColor: 'rgba(163,230,53,0.25)',
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 160,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  crumbText: { color: '#CFE7C4', fontSize: 11, fontWeight: '700' },

  rail: { left: 9, position: 'absolute', width: 2 },
  railFillWrap: { borderRadius: 2, overflow: 'hidden', width: 2 },

  pageContent: { paddingHorizontal: 22 },
  bigNumber: { position: 'absolute', right: 18 },
  title: { color: TEXT, fontSize: 29, fontWeight: '900', letterSpacing: -0.6, lineHeight: 32, marginBottom: 8 },
  lead: { color: SUB, fontSize: 14, lineHeight: 20, marginBottom: 18, maxWidth: 300 },

  cardBody: { padding: 14 },
  cardBodyTight: { padding: 12 },
  label: { color: SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4, marginBottom: 9, marginLeft: 2 },
  labelGap: { marginTop: 14 },
  labelLime: { color: LIME },
  activityLabel: { marginTop: 14 },

  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  goalTileWrap: { width: '48.5%' },
  goalTileWide: { width: '100%' },
  goalTile: { ...optionBase, borderRadius: 16, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 13 },
  goalTileRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  goalIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 9,
    height: 30,
    justifyContent: 'center',
    marginBottom: 9,
    width: 30,
  },
  goalIconWide: { marginBottom: 0 },
  goalIconSelected: { backgroundColor: 'rgba(163,230,53,0.16)' },
  goalLabel: { color: TEXT, fontSize: 14, fontWeight: '800' },
  goalCaption: { color: SUB, fontSize: 11.5, marginTop: 2 },
  optionSelected: { borderColor: LIME },
  check: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 10,
    borderWidth: 1.5,
    height: 20,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    top: 10,
    width: 20,
  },
  checkOn: { backgroundColor: LIME, borderColor: LIME },

  segmented: { ...optionBase, borderRadius: 14, flexDirection: 'row', gap: 6, padding: 4 },
  segmentedItem: { alignItems: 'center', borderRadius: 10, flex: 1, overflow: 'hidden', paddingHorizontal: 4, paddingVertical: 10 },
  segmentedItemOn: { borderColor: LIME, borderWidth: 1 },
  segmentedFill: { borderRadius: 10 },
  segmentedText: { color: SUB, fontSize: 12.5, fontWeight: '700' },
  segmentedTextOn: { color: TEXT },

  days: { flexDirection: 'row', gap: 5 },
  dayWrap: { flex: 1 },
  day: { ...optionBase, alignItems: 'center', borderRadius: 12, height: 44, justifyContent: 'center' },
  dayOn: {
    borderColor: 'transparent',
    ...Platform.select({
      web: { boxShadow: '0 0 14px rgba(163,230,53,0.35)' },
      default: { shadowColor: LIME, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
    }),
  },
  dayText: { color: '#D7DDD9', fontSize: 15, fontWeight: '800' },
  dayTextOn: { color: '#061006' },
  daysHint: { color: SUB, fontSize: 12, marginLeft: 2, marginTop: 9 },
  daysHintStrong: { color: LIME, fontWeight: '700' },

  counters: { flexDirection: 'row', gap: 7, marginTop: 10 },
  keypadOverlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.65)' },
  keypadSheet: { width: '100%', maxWidth: 520 },
  counter: { ...optionBase, alignItems: 'center', borderRadius: 15, flex: 1, paddingBottom: 8, paddingHorizontal: 6, paddingTop: 9 },
  counterLabel: { color: SUB, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.3 },
  counterEdit: { alignSelf: 'stretch', borderRadius: 8, justifyContent: 'center', minHeight: 40 },
  counterValue: { color: TEXT, fontSize: 22, fontVariant: ['tabular-nums'], fontWeight: '900', textAlign: 'center' },
  counterUnit: { color: SUB, fontSize: 11, fontWeight: '700' },
  counterButtons: { flexDirection: 'row', gap: 6 },
  counterButton: {
    alignItems: 'center',
    backgroundColor: '#0C0F0D',
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 9,
    borderWidth: 1,
    height: 26,
    justifyContent: 'center',
    width: 30,
  },
  counterButtonPressed: { backgroundColor: 'rgba(163,230,53,0.18)' },
  counterSign: { color: LIME, fontSize: 16, fontWeight: '800', lineHeight: 18 },

  activities: { gap: 5 },
  activity: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activityBars: { alignItems: 'flex-end', flexDirection: 'row', gap: 2, height: 16, width: 26 },
  activityBar: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 1, width: 4 },
  activityBarOn: { backgroundColor: LIME },
  activityTitleRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  activityTitle: { color: TEXT, fontSize: 13.5, fontWeight: '800' },
  activityCaption: { color: SUB, fontSize: 11 },
  activityFactor: { color: MUTE, fontSize: 12, fontWeight: '700' },
  activityFactorOn: { color: LIME },
  tag: {
    backgroundColor: LIME,
    borderRadius: 5,
    color: '#071006',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    overflow: 'hidden',
    paddingHorizontal: 5,
    paddingVertical: 2,
  },

  heroEdge: { borderRadius: 40, marginBottom: 12, padding: 1 },
  hero: { borderRadius: 39, overflow: 'hidden', paddingBottom: 20, paddingHorizontal: 20, paddingTop: 22 },
  heroLabel: { color: '#B9F27A', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4 },
  heroValue: { color: TEXT, fontSize: 46, fontWeight: '900', letterSpacing: -1.5, marginTop: 4 },
  heroUnit: { color: '#CFE7C4', fontSize: 15, fontWeight: '700', letterSpacing: 0 },
  heroEmpty: { color: '#CFE7C4', fontSize: 15, lineHeight: 21, marginTop: 8 },
  heroMacros: { flexDirection: 'row', gap: 6, marginTop: 12 },
  heroMacro: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  heroMacroLabel: { color: '#CFD8D2', fontSize: 11 },
  heroMacroValue: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },

  summaryRow: { flexDirection: 'row', gap: 8 },
  summaryItem: { ...optionBase, borderRadius: 15, flex: 1, paddingHorizontal: 12, paddingVertical: 11 },
  summaryTitle: { color: SUB, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  summaryValue: { color: TEXT, fontSize: 14.5, fontWeight: '800', marginTop: 3 },
  summaryEdit: { color: LIME, fontSize: 11, marginTop: 2 },

  ctaShadow: {
    borderRadius: 20,
    ...Platform.select({
      web: { boxShadow: '0 8px 26px rgba(163,230,53,0.28)' },
      default: { elevation: 8, shadowColor: LIME, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 16 },
    }),
  },
  ctaPressed: { transform: [{ translateY: 2 }, { scale: 0.99 }] },
  ctaDisabled: { opacity: 0.55 },
  cta: { alignItems: 'center', borderRadius: 20, height: 58, justifyContent: 'center', overflow: 'hidden' },
  ctaText: { color: '#061006', fontSize: 16, fontWeight: '900' },
  ctaArrow: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderRadius: 14,
    height: 40,
    justifyContent: 'center',
    position: 'absolute',
    right: 9,
    width: 40,
  },
  ctaLip: { backgroundColor: 'rgba(0,0,0,0.18)', bottom: 0, height: 3, left: 0, position: 'absolute', right: 0 },
  under: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginTop: 12, minHeight: 22 },
  underSplit: { justifyContent: 'space-between' },
  back: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  backText: { color: SUB, fontSize: 13, fontWeight: '700' },
});

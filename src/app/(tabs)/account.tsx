import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_BOTTOM_BAR_CONTENT_HEIGHT } from '@/components/app-bottom-bar';
import { GlassScreen } from '@/components/glass-screen';
import {
  GradientButton,
  LipCard,
  OutlinePill,
  SectionHeader,
  Toggle,
} from '@/components/profile/profile-blocks';
import { ProfileIcon, type ProfileIconName } from '@/components/profile/profile-icons';
import { TrainingWeek } from '@/components/training-week';
import { useAuth } from '@/hooks/use-auth';
import { useGymApp } from '@/hooks/use-gym-app';
import { formatLifted, formatTrainingSince, getProfileStats, workoutsLabel } from '@/lib/profile-stats';
import { MAX_WEEKLY_WORKOUT_GOAL, MIN_WEEKLY_WORKOUT_GOAL } from '@/lib/workout-goal';
import { readTrainingPreferences, TRAINING_GOALS, TRAINING_LEVELS, TRAINING_LOCATIONS } from '@/lib/training-preferences';
import { getAiCoachApiKey, removeAiCoachApiKey, saveAiCoachApiKey } from '@/services/ai-coach-key-storage';

const LIME = '#A3E635';

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [settingsY, setSettingsY] = useState(0);
  const { userName, setUserName, sessions } = useGymApp();
  const { signOut, user, weeklyWorkoutGoal, setWeeklyWorkoutGoal } = useAuth();

  const [nickDraft, setNickDraft] = useState(userName);
  const [editingNick, setEditingNick] = useState(false);
  const [savingNick, setSavingNick] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiCoachKeyDraft, setAiCoachKeyDraft] = useState('');
  const [savedAiCoachKey, setSavedAiCoachKey] = useState<{ userId: string; exists: boolean } | null>(null);
  const [loadedAiCoachKeyFor, setLoadedAiCoachKeyFor] = useState<string | null>(null);
  const [savingAiCoachKey, setSavingAiCoachKey] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const stats = useMemo(() => getProfileStats(sessions), [sessions]);
  const loadingAiCoachKey = Boolean(user?.id && user.id !== loadedAiCoachKeyFor);
  const hasAiCoachKey = Boolean(user?.id && savedAiCoachKey?.userId === user.id && savedAiCoachKey.exists);
  const initial = (userName.trim().slice(0, 1) || 'T').toLocaleUpperCase();
  const maxVolume = Math.max(...stats.weeklyVolumes, 1);
  const { goal, level, location } = readTrainingPreferences(user?.user_metadata.training_preferences);
  const trainingDetails = [goal && TRAINING_GOALS[goal], level && TRAINING_LEVELS[level], location && TRAINING_LOCATIONS[location]]
    .filter(Boolean).join(' · ');

  useEffect(() => {
    let isMounted = true;
    if (!user?.id) return () => { isMounted = false; };

    void getAiCoachApiKey(user.id).then((key) => {
      if (isMounted) {
        setSavedAiCoachKey({ userId: user.id, exists: Boolean(key) });
        setAiCoachKeyDraft('');
        setLoadedAiCoachKeyFor(user.id);
      }
    }).catch((error: unknown) => {
      if (isMounted) {
        setAccountError(error instanceof Error ? error.message : 'Nie udało się odczytać klucza API Trenera AI.');
        setSavedAiCoachKey({ userId: user.id, exists: false });
        setLoadedAiCoachKeyFor(user.id);
      }
    });

    return () => { isMounted = false; };
  }, [user?.id]);

  async function saveNick() {
    const nextNick = nickDraft.trim();
    if (savingNick) return;
    if (!nextNick || nextNick === userName) {
      setEditingNick(false);
      setNickDraft(userName);
      return;
    }
    setAccountError(null);
    setSavingNick(true);
    try {
      await setUserName(nextNick);
      setEditingNick(false);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Nie udało się zapisać nicku.');
    } finally {
      setSavingNick(false);
    }
  }

  async function saveWeeklyGoal(goal: number) {
    if (goal === weeklyWorkoutGoal || savingGoal) return;
    setAccountError(null);
    setSavingGoal(true);
    try {
      await setWeeklyWorkoutGoal(goal);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Nie udało się zapisać celu treningowego.');
    } finally {
      setSavingGoal(false);
    }
  }

  async function saveAiCoachKey() {
    if (!user?.id || savingAiCoachKey) return;
    setAccountError(null);
    setSavingAiCoachKey(true);
    try {
      await saveAiCoachApiKey(user.id, aiCoachKeyDraft);
      setSavedAiCoachKey({ userId: user.id, exists: true });
      setAiCoachKeyDraft('');
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Nie udało się zapisać klucza API Trenera AI.');
    } finally {
      setSavingAiCoachKey(false);
    }
  }

  async function deleteAiCoachKey() {
    if (!user?.id || savingAiCoachKey) return;
    setAccountError(null);
    setSavingAiCoachKey(true);
    try {
      await removeAiCoachApiKey(user.id);
      setSavedAiCoachKey({ userId: user.id, exists: false });
      setAiCoachKeyDraft('');
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Nie udało się usunąć klucza API Trenera AI.');
    } finally {
      setSavingAiCoachKey(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setAccountError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Nie udało się wylogować.');
      setSigningOut(false);
    }
  }

  async function inviteFriend() {
    const message = 'Trenuj ze mną w GYM LOG – zapisuj treningi i trzymaj passę!';
    const url = 'https://gymapp-one-lemon.vercel.app';
    try {
      if (Platform.OS === 'web' && typeof navigator.share === 'function') {
        await navigator.share({ text: message, url });
      } else if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(`${message} ${url}`);
        setAccountError(null);
        setInviteCopied(true);
      } else {
        await Share.share({ message: `${message} ${url}` });
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setAccountError('Nie udało się udostępnić zaproszenia.');
    }
  }

  const aiStatus = loadingAiCoachKey
    ? 'Sprawdzanie ustawienia…'
    : hasAiCoachKey ? 'Własny klucz Gemini · zapisany' : 'Klucz aplikacji · możesz dodać własny';

  return (
    <GlassScreen edges={['top']}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: APP_BOTTOM_BAR_CONTENT_HEIGHT + insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          {/* Nagłówek jak „CZAS NA RUCH / Wybierz trening” */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>TWOJE MIEJSCE</Text>
              <Text style={styles.title}>Konto</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Przejdź do ustawień"
              onPress={() => scrollRef.current?.scrollTo({ y: settingsY, animated: true })}
              style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.7 }]}>
              <ProfileIcon name="gear" size={19} />
            </Pressable>
          </View>

          {/* Awatar w stylu przycisku ▶ z paska + warga */}
          <View style={styles.me}>
            <View style={styles.avatarLip}>
              <View style={styles.avatarRing}>
                <LinearGradient colors={['#22C55E', LIME]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarFill}>
                  <Text style={styles.avatarInitial}>{initial}</Text>
                </LinearGradient>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Zmień nick"
                onPress={() => {
                  setNickDraft(userName);
                  setEditingNick(!editingNick);
                }}
                hitSlop={8}
                style={styles.avatarEdit}>
                <ProfileIcon name="pencil" size={17} />
              </Pressable>
            </View>

            {editingNick ? (
              <View style={styles.nickEdit}>
                <TextInput
                  accessibilityLabel="Nazwa użytkownika"
                  value={nickDraft}
                  onChangeText={setNickDraft}
                  onSubmitEditing={() => { void saveNick(); }}
                  autoFocus
                  placeholder="Twój nick"
                  placeholderTextColor="#737E70"
                  selectionColor="#22C55E"
                  returnKeyType="done"
                  maxLength={24}
                  style={styles.nickInput}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Zapisz nick"
                  disabled={savingNick}
                  onPress={() => { void saveNick(); }}
                  style={styles.nickSave}>
                  {savingNick ? <ActivityIndicator color="#04210F" /> : <Text style={styles.nickSaveText}>Zapisz</Text>}
                </Pressable>
              </View>
            ) : (
              <Text style={styles.name} numberOfLines={1}>{userName || 'Twój nick'}</Text>
            )}
            <Text style={styles.meta}>
              {editingNick
                ? '3–24 znaki: litery bez polskich znaków, cyfry, „_” i „-”.'
                : formatTrainingSince(stats.firstWorkoutAt)}
            </Text>
          </View>

          {accountError ? (
            <View style={styles.error}>
              <Text accessibilityRole="alert" style={styles.errorText}>{accountError}</Text>
            </View>
          ) : null}

          {/* 3 kafle liczb */}
          <View style={styles.stats}>
            <StatTile icon="flame" value={String(stats.streak)} label="DNI PASSY" />
            <StatTile icon="dumbbell" value={String(stats.totalWorkouts)} label={workoutsLabel(stats.totalWorkouts).toLocaleUpperCase()} />
            <StatTile icon="weight" value={formatLifted(stats.liftedKg)} label="PODNIESIONE" />
          </View>

          {/* Twój cel */}
          <SectionHeader
            eyebrow="TWÓJ CEL"
            title={`${weeklyWorkoutGoal} ${workoutsLabel(weeklyWorkoutGoal)} w tygodniu`}
            right={<OutlinePill label={goalOpen ? 'Gotowe' : 'Zmień'} onPress={() => setGoalOpen((open) => !open)} />}
          />
          <LipCard highlighted>
            <View style={styles.week}>
              <TrainingWeek days={stats.weekDays} done={stats.doneThisWeek} goal={weeklyWorkoutGoal} />
            </View>
            {goalOpen ? (
              <View style={styles.goalPicker} accessibilityRole="radiogroup">
                {Array.from(
                  { length: MAX_WEEKLY_WORKOUT_GOAL - MIN_WEEKLY_WORKOUT_GOAL + 1 },
                  (_, index) => MIN_WEEKLY_WORKOUT_GOAL + index,
                ).map((goal) => {
                  const selected = goal === weeklyWorkoutGoal;
                  return (
                    <Pressable
                      key={goal}
                      accessibilityRole="radio"
                      accessibilityLabel={`Cel: ${goal} ${workoutsLabel(goal)} w tygodniu`}
                      accessibilityState={{ checked: selected, disabled: savingGoal }}
                      disabled={savingGoal}
                      onPress={() => { void saveWeeklyGoal(goal); }}
                      style={[styles.goalChip, selected && styles.goalChipOn]}>
                      <Text style={[styles.goalChipText, selected && styles.goalChipTextOn]}>{goal}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </LipCard>

          {/* Znajomi – jak karta „Proponowany” */}
          <SectionHeader eyebrow="SPOŁECZNOŚĆ" title="Znajomi" soon />
          <View style={styles.friendsLip}>
            <LinearGradient
              colors={['#1B4325', '#0E1C13']}
              locations={[0, 0.6]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.friends}>
              <View pointerEvents="none" style={styles.orb} />
              <View style={styles.friendsTop}>
                <ProfileIcon name="users" size={30} strokeWidth={1.7} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.friendsTitle}>Trenuj z ekipą</Text>
                  <Text style={styles.friendsText}>Zobaczysz passy znajomych i porównacie tygodnie.</Text>
                </View>
              </View>
              <View style={styles.ghosts}>
                {[0, 1, 2].map((index) => (
                  <View key={index} style={styles.ghost}>
                    <ProfileIcon name="user" size={18} />
                  </View>
                ))}
              </View>
              <View style={{ marginTop: 14 }}>
                <GradientButton
                  label={inviteCopied ? 'Skopiowano zaproszenie' : 'Zaproś znajomego'}
                  icon={<ProfileIcon name="userPlus" size={18} color="#04210F" fill="none" strokeWidth={2.2} />}
                  onPress={inviteFriend}
                />
              </View>
            </LinearGradient>
          </View>

          {/* Statystyki – zapowiedź z prawdziwą objętością tygodni */}
          <SectionHeader
            eyebrow="TWOJE LICZBY"
            title="Statystyki"
            soon
            right={<OutlinePill label="Więcej" disabled accessibilityLabel="Więcej statystyk – wkrótce" />}
          />
          <LipCard contentStyle={styles.chart}>
            <View style={styles.bars}>
              {stats.weeklyVolumes.map((volume, index) => {
                const isCurrent = index === stats.weeklyVolumes.length - 1;
                const height = `${Math.max(8, (volume / maxVolume) * 100)}%` as const;
                return isCurrent ? (
                  <LinearGradient key={index} colors={[LIME, '#22C55E']} style={[styles.bar, { height }]} />
                ) : (
                  <View key={index} style={[styles.bar, styles.barOff, { height }]} />
                );
              })}
            </View>
            <View style={styles.chartFoot}>
              <Text style={styles.chartLabel}>Objętość · ostatnie 7 tygodni</Text>
              {stats.volumeChangePct !== null ? (
                <Text style={styles.chartChange}>
                  {stats.volumeChangePct > 0 ? '+' : ''}{stats.volumeChangePct}%
                </Text>
              ) : null}
            </View>
          </LipCard>

          {/* Ustawienia */}
          <View onLayout={(event) => setSettingsY(event.nativeEvent.layout.y)}>
            <SectionHeader eyebrow="DOPASUJ POD SIEBIE" title="Ustawienia" />
          </View>
          <LipCard>
            <SettingsRow
              icon="sliders"
              title="Profil treningowy"
              subtitle={trainingDetails || 'Ustaw cel, doświadczenie i miejsce treningu'}
              onPress={() => router.push({ pathname: '/onboarding', params: { mode: 'edit' } })}
              right={<ProfileIcon name="chevron" size={15} strokeWidth={2.6} />}
            />
            <SettingsRow icon="scale" title="Jednostki" subtitle="Ciężar i masa ciała" right={<Text style={styles.rowValue}>kg</Text>} />
            <SettingsRow
              icon="bell"
              title="Przypomnienia"
              subtitle="Czas na kolejny trening"
              right={<Toggle value={remindersEnabled} onChange={setRemindersEnabled} accessibilityLabel="Przypomnienia o treningu" />}
            />
            <SettingsRow
              icon="spark"
              title="Trener AI"
              subtitle={aiStatus}
              onPress={() => setAiOpen((open) => !open)}
              right={
                <View style={{ transform: [{ rotate: aiOpen ? '90deg' : '0deg' }] }}>
                  <ProfileIcon name="chevron" size={15} strokeWidth={2.6} />
                </View>
              }
            />
            {aiOpen ? (
              <View style={styles.aiPanel}>
                <TextInput
                  accessibilityLabel="Klucz API Gemini"
                  value={aiCoachKeyDraft}
                  onChangeText={setAiCoachKeyDraft}
                  placeholder={hasAiCoachKey ? 'Wpisz nowy klucz, aby go zmienić' : 'Wklej klucz API Gemini'}
                  placeholderTextColor="#737E70"
                  selectionColor="#22C55E"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  maxLength={512}
                  editable={!loadingAiCoachKey && !savingAiCoachKey}
                  style={styles.aiInput}
                />
                <Text style={styles.aiHint}>
                  Opcjonalny klucz Google Gemini – bez niego działa klucz aplikacji. Klucz zostaje na tym urządzeniu i jest wysyłany przez HTTPS tylko przy zapytaniu.
                </Text>
                <View style={styles.aiButtons}>
                  <View style={{ flex: 1 }}>
                    <GradientButton
                      label={savingAiCoachKey ? 'Zapisywanie…' : 'Zapisz klucz'}
                      height={44}
                      disabled={loadingAiCoachKey || savingAiCoachKey || !aiCoachKeyDraft.trim()}
                      onPress={() => { void saveAiCoachKey(); }}
                    />
                  </View>
                  {hasAiCoachKey ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={savingAiCoachKey || loadingAiCoachKey}
                      onPress={() => { void deleteAiCoachKey(); }}
                      style={styles.aiDelete}>
                      <Text style={styles.aiDeleteText}>Usuń</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}
          </LipCard>

          <LipCard>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: signingOut }}
              disabled={signingOut}
              onPress={() => { void handleSignOut(); }}
              style={({ pressed }) => [styles.logout, pressed && { opacity: 0.7 }]}>
              {signingOut
                ? <ActivityIndicator color="#FCA5A5" />
                : <ProfileIcon name="logout" size={19} color="#FCA5A5" />}
              <Text style={styles.logoutText}>{signingOut ? 'Wylogowywanie…' : 'Wyloguj się'}</Text>
            </Pressable>
          </LipCard>

          <Text style={styles.credits}>
            <Text accessibilityRole="link" onPress={() => { void Linking.openURL('https://repdb.co'); }}>
              Exercise data & illustrations by RepDB (repdb.co)
            </Text>
            {'\n'}Dane produktów: Open Food Facts (ODbL)
          </Text>
        </View>
      </ScrollView>
    </GlassScreen>
  );
}

function StatTile({ icon, value, label }: { icon: ProfileIconName; value: string; label: string }) {
  return (
    <LipCard style={{ flex: 1 }} contentStyle={styles.statTile}>
      <ProfileIcon name={icon} size={30} strokeWidth={1.7} />
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </LipCard>
  );
}

function SettingsRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
}: {
  icon: ProfileIconName;
  title: string;
  subtitle: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <>
      <ProfileIcon name={icon} size={24} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
      {right}
    </>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: 'rgba(255,255,255,0.03)' }]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, marginBottom: 4 },
  eyebrow: { color: LIME, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 3 },
  title: { color: '#F5F7F2', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  iconButton: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(4,8,6,0.6)',
    borderWidth: 1, borderColor: 'rgba(163,230,53,0.3)', alignItems: 'center', justifyContent: 'center',
  },
  me: { alignItems: 'center', paddingTop: 6, paddingBottom: 4 },
  avatarLip: { width: 108, borderRadius: 54, backgroundColor: '#3f7a0f', paddingBottom: 6 },
  avatarRing: {
    width: 108, height: 108, borderRadius: 54, backgroundColor: '#000', padding: 3,
    borderWidth: 2.5, borderColor: 'rgba(190,242,100,0.55)',
  },
  avatarFill: { flex: 1, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { color: '#06210D', fontSize: 44, fontWeight: '900' },
  avatarEdit: {
    position: 'absolute', right: -4, bottom: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: '#0B0D0B',
    borderWidth: 1.5, borderColor: 'rgba(163,230,53,0.5)', borderBottomWidth: 3, borderBottomColor: '#000',
    alignItems: 'center', justifyContent: 'center',
  },
  name: { color: '#F5F7F2', fontSize: 24, fontWeight: '900', letterSpacing: -0.4, marginTop: 14, maxWidth: '90%' },
  meta: { color: '#8A948C', fontSize: 12.5, marginTop: 2, textAlign: 'center' },
  nickEdit: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, width: '100%', maxWidth: 320 },
  nickInput: {
    flex: 1, height: 44, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(163,230,53,0.4)',
    backgroundColor: 'rgba(4,8,6,0.6)', color: '#F5F7F2', fontSize: 16, fontWeight: '800', paddingHorizontal: 14,
  },
  nickSave: { height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: '#3f7a0f' },
  nickSaveText: { color: '#04210F', fontWeight: '900', fontSize: 14 },
  error: { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(248,113,113,0.25)', backgroundColor: 'rgba(248,113,113,0.08)', padding: 12 },
  errorText: { color: '#FECACA', fontSize: 14, lineHeight: 20 },
  stats: { flexDirection: 'row', gap: 9, marginTop: 4 },
  statTile: { alignItems: 'center', paddingTop: 14, paddingBottom: 12, paddingHorizontal: 6 },
  statValue: { color: '#F5F7F2', fontSize: 22, fontWeight: '900', letterSpacing: -0.3, marginTop: 8 },
  statLabel: { color: '#9AA69F', fontSize: 9.5, fontWeight: '900', letterSpacing: 1.1 },
  goalPicker: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingBottom: 14 },
  week: { paddingHorizontal: 16, paddingVertical: 14 },
  goalChip: {
    flex: 1, height: 38, borderRadius: 12, backgroundColor: '#000', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 3, borderBottomColor: '#000', alignItems: 'center', justifyContent: 'center',
  },
  goalChipOn: { backgroundColor: LIME, borderColor: LIME, borderBottomColor: '#3f7a0f' },
  goalChipText: { color: '#CFD7D1', fontSize: 14, fontWeight: '900' },
  goalChipTextOn: { color: '#04210F' },
  friendsLip: { borderRadius: 26, backgroundColor: '#0a2412', paddingBottom: 5 },
  friends: { borderRadius: 26, borderWidth: 1, borderColor: 'rgba(163,230,53,0.22)', padding: 18, overflow: 'hidden' },
  orb: { position: 'absolute', right: -40, top: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(163,230,53,0.09)' },
  friendsTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  friendsTitle: { color: '#F5F7F2', fontSize: 18, fontWeight: '900' },
  friendsText: { color: '#C9D1CB', fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  ghosts: { flexDirection: 'row', marginTop: 14 },
  ghost: {
    width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(190,242,100,0.45)',
    backgroundColor: 'rgba(4,8,6,0.5)', marginRight: -6, alignItems: 'center', justifyContent: 'center',
  },
  chart: { paddingVertical: 14, paddingHorizontal: 16 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: 64 },
  bar: { flex: 1, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  barOff: { backgroundColor: 'rgba(255,255,255,0.07)' },
  chartFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 9 },
  chartLabel: { color: '#8A948C', fontSize: 11.5 },
  chartChange: { color: '#4ADE80', fontSize: 11.5, fontWeight: '800' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)',
  },
  rowTitle: { color: '#F5F7F2', fontSize: 15, fontWeight: '900' },
  rowSubtitle: { color: '#7F8983', fontSize: 12, marginTop: 2 },
  rowValue: { color: LIME, fontSize: 13, fontWeight: '900' },
  aiPanel: { paddingHorizontal: 16, paddingBottom: 16 },
  aiInput: {
    minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.04)', paddingHorizontal: 12, color: '#F5F7F2', fontSize: 14,
  },
  aiHint: { color: '#7F8983', fontSize: 11, lineHeight: 16, marginTop: 8 },
  aiButtons: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'flex-start' },
  aiDelete: {
    height: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(252,165,165,0.3)',
    alignItems: 'center', justifyContent: 'center',
  },
  aiDeleteText: { color: '#FECACA', fontSize: 13, fontWeight: '800' },
  logout: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: '#FCA5A5', fontSize: 14, fontWeight: '900' },
  credits: { color: '#4B544E', fontSize: 10.5, lineHeight: 17, textAlign: 'center', marginTop: 6 },
});

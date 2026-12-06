import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { DietProfile } from '@/components/diet/diet-profile';
import { OnboardingFlow } from '@/components/onboarding/onboarding-flow';
import { WorkoutButton, WorkoutScreen } from '@/components/workout-ui';
import { useAuth } from '@/hooks/use-auth';
import { getSafeShareReturnTo } from '@/lib/auth-return-to';
import {
  DEFAULT_ANSWERS,
  toDietProfile,
  type OnboardingAnswers,
} from '@/lib/onboarding-answers';
import {
  readTrainingPreferences,
  toOnboardingTrainingGoal,
  toStoredTrainingGoal,
} from '@/lib/training-preferences';
import { activityFromWeeklyGoal, type DietProfileInput } from '@/lib/nutrition';
import {
  DEFAULT_WEEKLY_WORKOUT_GOAL,
  isValidWeeklyWorkoutGoal,
} from '@/lib/workout-goal';
import { loadDietProfile } from '@/services/diet-repository';

type DietProfileLoadResult = {
  userId: string;
  attempt: number;
  profile: DietProfileInput | null;
  error: string | null;
};

function toTrainingPreferences(answers: OnboardingAnswers) {
  return {
    goal: toStoredTrainingGoal(answers.goal),
    level: answers.experience,
    location: answers.place,
  };
}

export default function OnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; returnTo?: string | string[] }>();
  const { user, weeklyWorkoutGoal, saveTrainingPreferences, finishOnboarding } = useAuth();
  const editing = params.mode === 'edit' && user?.user_metadata.onboarding_pending !== true;
  const destination = (getSafeShareReturnTo(params.returnTo) ?? '/(tabs)/training') as Href;
  const storedPreferences = readTrainingPreferences(user?.user_metadata.training_preferences);
  const [profileLoadResult, setProfileLoadResult] = useState<DietProfileLoadResult | null>(null);
  const [profileLoadAttempt, setProfileLoadAttempt] = useState(0);
  const [pendingAnswers, setPendingAnswers] = useState<OnboardingAnswers | null>(null);
  const [showDietStep, setShowDietStep] = useState(false);
  const [flowStep, setFlowStep] = useState(0);
  const [skipError, setSkipError] = useState<string | null>(null);

  const currentProfileResult = profileLoadResult
    && profileLoadResult.userId === user?.id
    && profileLoadResult.attempt === profileLoadAttempt
    ? profileLoadResult
    : null;
  const dietProfile = currentProfileResult?.profile ?? null;
  const profileError = currentProfileResult?.error ?? null;
  const profileLoading = Boolean(user?.id) && currentProfileResult === null;

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      return;
    }

    loadDietProfile(user.id)
      .then((profile) => {
        if (active) setProfileLoadResult({
          userId: user.id,
          attempt: profileLoadAttempt,
          profile,
          error: null,
        });
      })
      .catch((reason: unknown) => {
        if (active) setProfileLoadResult({
          userId: user.id,
          attempt: profileLoadAttempt,
          profile: null,
          error: reason instanceof Error ? reason.message : 'Nie udało się wczytać profilu diety.',
        });
      });

    return () => {
      active = false;
    };
  }, [profileLoadAttempt, user?.id]);

  const initialAnswers = useMemo<Partial<OnboardingAnswers>>(() => ({
    goal: toOnboardingTrainingGoal(storedPreferences.goal),
    experience: storedPreferences.level ?? DEFAULT_ANSWERS.experience,
    place: storedPreferences.location ?? DEFAULT_ANSWERS.place,
    workoutsPerWeek: isValidWeeklyWorkoutGoal(weeklyWorkoutGoal)
      ? weeklyWorkoutGoal
      : DEFAULT_WEEKLY_WORKOUT_GOAL,
    bodyDataProvided: dietProfile !== null,
    ...(dietProfile ? {
      sex: dietProfile.sex,
      age: dietProfile.age,
      heightCm: dietProfile.heightCm,
      weightKg: dietProfile.weightKg,
      activity: dietProfile.activity,
    } : {
      activity: activityFromWeeklyGoal(weeklyWorkoutGoal),
    }),
  }), [dietProfile, storedPreferences.goal, storedPreferences.level, storedPreferences.location, weeklyWorkoutGoal]);

  const initialDietProfile = useMemo(
    () => pendingAnswers?.bodyDataProvided ? toDietProfile(pendingAnswers) : undefined,
    [pendingAnswers],
  );

  function closeEditor() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
  }

  async function complete() {
    if (editing) {
      closeEditor();
      return;
    }
    await finishOnboarding();
    router.replace(destination);
  }

  async function skipAll() {
    try {
      await complete();
    } catch (reason) {
      setSkipError(reason instanceof Error ? reason.message : 'Nie udało się pominąć konfiguracji.');
      throw reason;
    }
  }

  async function finish(answers: OnboardingAnswers) {
    if (!isValidWeeklyWorkoutGoal(answers.workoutsPerWeek)) {
      throw new Error('Cel treningowy musi wynosić od 1 do 7 treningów tygodniowo.');
    }
    await saveTrainingPreferences(toTrainingPreferences(answers), answers.workoutsPerWeek);
    if (answers.bodyDataProvided) {
      setPendingAnswers(answers);
      setFlowStep(3);
      setShowDietStep(true);
      return;
    }
    await complete();
  }

  if (!editing && user?.user_metadata.onboarding_pending !== true) {
    return <Redirect href={destination} />;
  }

  if (profileLoading) {
    return (
      <WorkoutScreen>
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <ActivityIndicator color="#A3E635" />
          <Text className="text-center text-sm text-white/65">Wczytuję zapisane odpowiedzi…</Text>
        </View>
      </WorkoutScreen>
    );
  }

  if (profileError) {
    return (
      <WorkoutScreen>
        <View className="flex-1 justify-center gap-4 px-6">
          <Text accessibilityRole="alert" className="text-center text-sm text-red-300">{profileError}</Text>
          <WorkoutButton label="Spróbuj ponownie" onPress={() => setProfileLoadAttempt((attempt) => attempt + 1)} />
          {skipError && <Text accessibilityRole="alert" className="text-center text-sm text-red-300">{skipError}</Text>}
          <WorkoutButton label="Pomiń konfigurację" onPress={() => { void skipAll().catch(() => undefined); }} />
        </View>
      </WorkoutScreen>
    );
  }

  if (showDietStep && pendingAnswers?.bodyDataProvided && initialDietProfile) {
    return (
      <DietProfile
        onboarding={{
          initialProfile: initialDietProfile,
          startAtGoal: true,
          step: 5,
          totalSteps: 5,
          onComplete: complete,
          onBack: () => setShowDietStep(false),
        }}
      />
    );
  }

  return (
    <OnboardingFlow
      initialAnswers={pendingAnswers ?? initialAnswers}
      initialStep={flowStep}
      onFinish={finish}
      onSkipAll={skipAll}
    />
  );
}

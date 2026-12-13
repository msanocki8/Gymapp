import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { getRepDBIllustration } from '@/constants/repdb-exercises';
import { exerciseThumbnails } from '@/constants/exercise-thumbnails';
import { supabase } from '@/lib/supabase';

async function getAnimationUrl(exerciseId: string) {
  if (!supabase) return null;

  const { data: exercise, error } = await supabase
    .from('exercise_catalog')
    .select('animation_path')
    .eq('id', exerciseId)
    .maybeSingle();

  if (error) return undefined;
  if (!exercise?.animation_path) return null;

  const { data } = await supabase.storage
    .from('exercise-animations')
    .createSignedUrl(exercise.animation_path, 3600);

  return data?.signedUrl;
}

export function ExerciseTechniquePreview({
  exerciseId,
  name,
  fallback,
}: {
  exerciseId: string;
  name: string;
  fallback: ReactNode;
}) {
  return <TechniquePreview key={exerciseId} exerciseId={exerciseId} name={name} fallback={fallback} />;
}

function TechniquePreview({
  exerciseId,
  name,
  fallback,
}: {
  exerciseId: string;
  name: string;
  fallback: ReactNode;
}) {
  const [animationUrl, setAnimationUrl] = useState<string | null>();
  const thumbnail = exerciseThumbnails[exerciseId];

  useEffect(() => {
    let active = true;
    void getAnimationUrl(exerciseId).then((url) => {
      if (active) setAnimationUrl(url);
    }).catch(() => {});
    return () => { active = false; };
  }, [exerciseId]);

  if (animationUrl) {
    return (
      <Image
        accessibilityLabel={`Animacja techniki ćwiczenia: ${name}`}
        source={{ uri: animationUrl, cacheKey: animationUrl.split('?')[0] }}
        placeholder={thumbnail}
        placeholderContentFit="contain"
        contentFit="contain"
        autoplay
        cachePolicy="disk"
        onError={() => setAnimationUrl(undefined)}
        style={StyleSheet.absoluteFill}
      />
    );
  }

  if (thumbnail) {
    return (
      <Image
        accessibilityLabel={`Pierwsza klatka animacji: ${name}`}
        source={thumbnail}
        contentFit="contain"
        style={StyleSheet.absoluteFill}
      />
    );
  }

  if (animationUrl === undefined) return null;

  const illustration = getRepDBIllustration(exerciseId);
  if (!illustration) return fallback;

  return <TechniqueImage key={exerciseId} illustration={illustration} name={name} fallback={fallback} />;
}

function TechniqueImage({
  illustration,
  name,
  fallback,
}: {
  illustration: NonNullable<ReturnType<typeof getRepDBIllustration>>;
  name: string;
  fallback: ReactNode;
}) {
  const { main, start, peak } = illustration;
  const [atPeak, setAtPeak] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed || main || !start || !peak) return;
    const timer = setInterval(() => setAtPeak((current) => !current), 1000);
    return () => clearInterval(timer);
  }, [failed, main, peak, start]);

  const file = main ?? (atPeak ? peak : start);
  if (failed || !file) return fallback;

  return (
    <Image
      accessibilityLabel={`Ilustracja techniki ćwiczenia: ${name}`}
      source={{
        uri: Platform.OS === 'web'
          ? `/exercises/${file}`
          : `https://raw.githubusercontent.com/RepDB/exercise-dataset/main/images/flat/${file}`,
      }}
      contentFit="contain"
      transition={220}
      cachePolicy="disk"
      onError={() => setFailed(true)}
      style={StyleSheet.absoluteFill}
    />
  );
}

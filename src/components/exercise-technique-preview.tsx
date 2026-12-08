import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { getRepDBIllustration } from '@/constants/repdb-exercises';

export function ExerciseTechniquePreview({
  exerciseId,
  name,
  fallback,
}: {
  exerciseId: string;
  name: string;
  fallback: ReactNode;
}) {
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

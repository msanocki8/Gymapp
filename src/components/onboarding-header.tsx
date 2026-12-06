import { Text, View } from 'react-native';

export function OnboardingHeader({ step, totalSteps = 4, title, description }: {
  step?: number;
  totalSteps?: number;
  title: string;
  description: string;
}) {
  return (
    <View className="gap-3">
      {step !== undefined && (
        <View className="gap-2">
          <Text className="text-xs font-bold tracking-widest text-mint">KROK {step} Z {totalSteps}</Text>
          <View className="flex-row gap-1.5">
            {Array.from({ length: totalSteps }, (_, index) => index + 1).map((index) => (
              <View key={index} className={`h-1 flex-1 rounded-full ${index <= step ? 'bg-mint' : 'bg-white/10'}`} />
            ))}
          </View>
        </View>
      )}
      <Text accessibilityRole="header" className="text-3xl font-black text-white">{title}</Text>
      <Text className="text-sm leading-5 text-white/65">{description}</Text>
    </View>
  );
}

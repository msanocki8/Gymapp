import { useRef } from 'react';
import type { ComponentRef, PropsWithChildren } from 'react';
import { AmbientBackground } from '@/components/ambient-background';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { SafeAreaView, SafeAreaViewProps } from 'react-native-safe-area-context';

import { GlassBlurTargetContext } from '@/components/glass-blur-context';


type GlassScreenProps = PropsWithChildren<{
  className?: string;
  edges?: SafeAreaViewProps['edges'];
  style?: StyleProp<ViewStyle>;
}>;

export function GlassScreen({ children, className = '', edges, style }: GlassScreenProps) {
  const blurTarget = useRef<ComponentRef<typeof View>>(null);

  return (
    <GlassBlurTargetContext.Provider value={blurTarget}>
      <SafeAreaView
        className={`relative flex-1 bg-ink-950 ${className}`}
        edges={edges}
        style={[styles.screen, style]}>
        <AmbientBackground blurTarget={blurTarget} />
        {children}
      </SafeAreaView>
    </GlassBlurTargetContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { overflow: 'hidden' },
});

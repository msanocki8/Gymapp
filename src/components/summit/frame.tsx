import { WebView } from 'react-native-webview';

import type { SummitFrameProps } from './frame-props';

export function SummitFrame({ html, onMessage, transparent = false }: SummitFrameProps) {
  return (
    <WebView
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      originWhitelist={['*']}
      source={{ html }}
      onMessage={(event) => onMessage(event.nativeEvent.data)}
      onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'}
      style={{ flex: 1, backgroundColor: transparent ? 'transparent' : '#070907' }}
      containerStyle={transparent ? { backgroundColor: 'transparent' } : undefined}
    />
  );
}

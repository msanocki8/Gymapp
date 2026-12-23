import { useEffect, useRef } from 'react';

import type { SummitFrameProps } from './frame-props';

export function SummitFrame({ html, onMessage, transparent = false }: SummitFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source === frame.current?.contentWindow && typeof event.data === 'string') onMessage(event.data);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onMessage]);
  return (
    <iframe
      ref={frame}
      srcDoc={html}
      sandbox="allow-scripts"
      title="GymLog"
      style={{ display: 'block', flex: 1, width: '100%', border: 0, colorScheme: transparent ? 'only light' : 'dark', background: transparent ? 'transparent' : '#070907' }}
    />
  );
}

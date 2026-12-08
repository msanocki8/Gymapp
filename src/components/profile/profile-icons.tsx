import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Outline icons drawn like the bottom bar: lime stroke, black fill.
export type ProfileIconName =
  | 'flame' | 'dumbbell' | 'weight' | 'users' | 'user' | 'userPlus' | 'chart'
  | 'sliders' | 'scale' | 'bell' | 'spark' | 'pencil' | 'gear' | 'logout' | 'chevron';

const LIME = '#A3E635';

export function ProfileIcon({
  name,
  size = 24,
  color = LIME,
  strokeWidth = 1.8,
  fill = '#000',
}: {
  name: ProfileIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
}) {
  const s = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const f = { ...s, fill };
  const n = { ...s, fill: 'none' };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'flame' && (
        <>
          <Path {...f} d="M12 2.5c1 2.6 3.2 4.1 4.4 6.6.5-.8.6-1.7.5-2.7 1.9 2 3.1 4.5 3.1 7.3a8 8 0 0 1-16 0c0-2.6 1.1-4.6 2.6-6.2.1 1.3.5 2.2 1.3 2.9.2-3.5 1.9-6 4.1-7.9Z" />
          <Path {...f} d="M12 12.5c1 1.4 2.6 2.4 2.6 4.4a2.6 2.6 0 0 1-5.2 0c0-1.9 1.6-3 2.6-4.4Z" />
        </>
      )}
      {name === 'dumbbell' && (
        <>
          <Rect {...f} x={2.5} y={8.5} width={3} height={7} rx={1.2} />
          <Rect {...f} x={5.5} y={6.5} width={3} height={11} rx={1.2} />
          <Rect {...f} x={15.5} y={6.5} width={3} height={11} rx={1.2} />
          <Rect {...f} x={18.5} y={8.5} width={3} height={7} rx={1.2} />
          <Path {...n} d="M8.5 12h7" />
        </>
      )}
      {name === 'weight' && (
        <>
          <Path {...n} d="M9 7.5a3 3 0 1 1 6 0" />
          <Path {...f} d="M6.6 8.5h10.8a1 1 0 0 1 1 .8l1.8 9.5a1 1 0 0 1-1 1.2H4.8a1 1 0 0 1-1-1.2l1.8-9.5a1 1 0 0 1 1-.8Z" />
          <Path {...n} d="M10 14.5h4" />
        </>
      )}
      {name === 'users' && (
        <>
          <Circle {...f} cx={17} cy={9} r={2.6} />
          <Path {...f} d="M14.8 14.6c2.8-.6 5.4.9 5.9 4.4h-4.5" />
          <Circle {...f} cx={9} cy={8.5} r={3.3} />
          <Path {...f} d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2Z" />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle {...f} cx={12} cy={8.5} r={3.6} />
          <Path {...f} d="M5 20c.9-3.6 3.7-5.6 7-5.6s6.1 2 7 5.6Z" />
        </>
      )}
      {name === 'userPlus' && (
        <>
          <Circle {...f} cx={10} cy={8.5} r={3.4} />
          <Path {...n} d="M4 19.5c.7-3.2 3-5 6-5 1.4 0 2.6.4 3.6 1" />
          <Path {...n} d="M18 14v6M15 17h6" />
        </>
      )}
      {name === 'chart' && (
        <>
          <Path {...n} d="M4 20h16" />
          <Rect {...f} x={5.5} y={12} width={3} height={5} rx={1} />
          <Rect {...f} x={10.5} y={7} width={3} height={10} rx={1} />
          <Rect {...f} x={15.5} y={9.5} width={3} height={7.5} rx={1} />
        </>
      )}
      {name === 'sliders' && (
        <>
          <Path {...n} d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <Circle {...f} cx={15} cy={7} r={2.2} />
          <Circle {...f} cx={9} cy={17} r={2.2} />
        </>
      )}
      {name === 'scale' && (
        <>
          <Rect {...f} x={4} y={4} width={16} height={16} rx={4} />
          <Path {...n} d="M8.5 10a5 5 0 0 1 7 0" />
          <Path {...n} d="M12 10.5 13.3 8" />
        </>
      )}
      {name === 'bell' && (
        <>
          <Path {...f} d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5Z" />
          <Path {...n} d="M10 20.5a2 2 0 0 0 4 0" />
        </>
      )}
      {name === 'spark' && (
        <>
          <Path {...f} d="M11 4 12.9 9.6l5.6 1.9-5.6 1.9L11 19l-1.9-5.6-5.6-1.9 5.6-1.9Z" />
          <Path {...n} d="M18.5 3v4M16.5 5h4" />
        </>
      )}
      {name === 'pencil' && (
        <>
          <Path {...f} d="M15.5 4.5l4 4L9 19H5v-4Z" />
          <Path {...n} d="M13.5 6.5l4 4" />
        </>
      )}
      {name === 'gear' && (
        <>
          <Path {...f} d="M10.3 3.5h3.4l.5 2.3 1.8 1 2.2-.8 1.7 2.9-1.7 1.6v2l1.7 1.6-1.7 2.9-2.2-.8-1.8 1-.5 2.3h-3.4l-.5-2.3-1.8-1-2.2.8-1.7-2.9L5.8 13v-2L4.1 9.4l1.7-2.9 2.2.8 1.8-1Z" />
          <Circle {...f} cx={12} cy={12} r={2.6} />
        </>
      )}
      {name === 'logout' && (
        <>
          <Path {...n} d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
          <Path {...n} d="M10 8l-4 4 4 4M6 12h10" />
        </>
      )}
      {name === 'chevron' && <Path {...n} d="M9 6l6 6-6 6" />}
    </Svg>
  );
}

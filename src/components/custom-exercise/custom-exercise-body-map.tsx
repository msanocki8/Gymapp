/**
 * Klikalna sylwetka do kreatora własnego ćwiczenia.
 * Kształty są te same co w muscle-engagement-map.tsx (skopiowane 1:1) – tamtej mapy nie da się użyć,
 * bo klikanie ma tylko z danymi o seriach, a pomocnicze mięśnie kolorowałaby na niebiesko („mało”).
 * Kolory: główny = limonka (jak „w zakresie”), pomocniczy = ciemna zieleń z przerywaną obwódką (kreator)
 * albo turkus jak w mapie w treningu (secondaryLook="cyan", karta ćwiczenia), brak = szary.
 * Używana też w karcie ćwiczenia (exercise-info-sheet.tsx) – bez onMusclePress.
 */
import { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';

import type { BodySide, MuscleRoles } from '@/lib/custom-exercises';
import type { MuscleId } from '@/lib/muscle-volume';

type Region = { group: MuscleId; path: string };

const frontRegions: Region[] = [
  { group: 'frontDelts', path: 'M101 88 C91 85 81 90 77 99 L82 112 L96 119 L114 101 C111 95 106 90 101 88 Z' },
  { group: 'lateralDelts', path: 'M76 97 C67 98 61 104 60 113 C59 123 66 131 78 133 L91 122 L82 113 C77 109 75 103 76 97 Z' },
  { group: 'chest', path: 'M137 104 C127 96 111 95 99 101 C91 105 89 115 92 126 C96 139 111 148 133 150 C137 140 139 127 137 104 Z' },
  { group: 'upperChest', path: 'M136 105 C126 99 111 98 100 103 C96 106 95 110 95 115 C108 112 123 114 136 121 Z' },
  { group: 'biceps', path: 'M76 130 C68 135 65 147 68 159 L76 183 C79 190 87 192 92 187 L89 159 C88 150 91 142 97 136 Z' },
  { group: 'forearms', path: 'M68 190 C63 197 63 207 66 217 L78 247 C81 254 89 255 94 250 L83 215 C81 207 82 198 87 191 Z' },
  { group: 'abs', path: 'M119 157 C124 154 131 154 138 157 L138 177 C132 180 125 180 119 177 Z' },
  { group: 'abs', path: 'M119 181 C125 184 132 184 138 181 L138 201 C132 204 125 204 119 201 Z' },
  { group: 'abs', path: 'M119 205 C125 208 132 208 138 205 L138 224 C132 227 125 227 119 224 Z' },
  { group: 'obliques', path: 'M94 148 C103 152 109 154 113 155 L113 218 C105 216 97 211 93 203 Z' },
  { group: 'quads', path: 'M111 260 C119 255 130 255 137 260 L137 349 C132 358 120 361 111 354 C105 340 103 324 104 306 Z' },
  { group: 'adductors', path: 'M129 266 C134 268 137 275 137 286 L136 329 C132 326 129 318 128 307 Z' },
  { group: 'calves', path: 'M112 371 C120 366 131 367 137 373 L135 435 C133 451 129 465 124 477 L109 477 C111 458 106 442 105 427 C104 407 107 386 112 371 Z' },
];

const backRegions: Region[] = [
  { group: 'rearDelts', path: 'M101 88 C90 85 79 90 75 100 L82 113 L96 120 L114 101 C111 95 106 90 101 88 Z' },
  { group: 'lateralDelts', path: 'M74 98 C66 99 60 106 60 115 C60 124 67 131 79 133 L92 122 L83 114 C77 109 74 104 74 98 Z' },
  { group: 'traps', path: 'M140 82 C129 82 117 91 108 103 L124 123 L138 141 Z' },
  { group: 'upperBack', path: 'M139 119 C130 123 124 133 121 146 L124 165 L138 159 Z' },
  { group: 'triceps', path: 'M76 130 C68 135 65 147 68 159 L76 183 C79 190 87 192 92 187 L89 159 C88 150 91 142 97 136 Z' },
  { group: 'forearms', path: 'M68 190 C63 197 63 207 66 217 L78 247 C81 254 89 255 94 250 L83 215 C81 207 82 198 87 191 Z' },
  { group: 'lats', path: 'M99 119 C107 126 112 135 114 146 L117 205 C109 217 98 225 89 220 C84 203 81 185 83 167 C84 147 89 131 99 119 Z' },
  { group: 'lowerBack', path: 'M118 153 C124 150 132 150 138 153 L138 229 C132 236 124 236 118 229 Z' },
  { group: 'glutes', path: 'M101 237 C111 229 126 231 138 237 L138 276 C129 287 116 290 104 282 C97 272 96 252 101 237 Z' },
  { group: 'hamstrings', path: 'M108 291 C117 285 129 287 138 293 L137 355 C132 366 121 371 111 364 C105 348 103 329 104 313 Z' },
  { group: 'adductors', path: 'M130 295 C135 299 137 307 137 321 L136 347 C132 343 129 334 128 324 Z' },
  { group: 'calves', path: 'M111 374 C117 367 130 367 137 374 L136 411 C134 423 125 431 115 425 C108 416 106 399 108 386 Z' },
];

const ARM = 'M82 91 C70 91 62 98 59 111 C56 123 62 139 66 152 L73 182 C75 190 82 194 89 190 L87 159 C86 147 90 137 101 126 L111 108 Z M73 188 C66 191 62 198 64 207 L76 246 C79 254 87 257 94 251 L84 215 C82 205 84 198 89 190 Z';
const LEG = 'M109 249 C98 254 94 269 96 287 L103 346 C105 362 112 372 123 373 C133 371 138 362 139 349 L139 267 C131 255 120 249 109 249 Z M113 374 C105 382 104 396 106 412 L111 449 C112 460 109 471 105 481 L139 481 C135 468 136 452 137 439 L139 376 C130 369 121 369 113 374 Z';
const TORSO = 'M116 69 L116 81 C106 83 96 87 86 94 C75 94 68 100 65 110 C62 122 70 134 81 140 L92 151 L91 218 C92 232 101 241 111 247 L169 247 C179 241 188 232 189 218 L188 151 L199 140 C210 134 218 122 215 110 C212 100 205 94 194 94 C184 87 174 83 164 81 L164 69 Z';
const MIRROR = 'translate(280 0) scale(-1 1)';

type Look = 'none' | 'primary' | 'secondary' | 'secondaryCyan';
const LOOKS: Record<Look, { hi: string; mid: string; base: string; stroke: string; width: number; dash?: string }> = {
  none: { hi: '#D5DDD8', mid: '#6B7A72', base: '#6B7A72', stroke: '#18211B', width: 1.15 },
  primary: { hi: '#E8FFAA', mid: '#B7FF35', base: '#79DD20', stroke: '#E8FFAA', width: 1.6 },
  secondary: { hi: '#8FBF5A', mid: '#4E8A22', base: '#2F5A15', stroke: '#9BCB62', width: 1.6, dash: '4 3' },
  secondaryCyan: { hi: '#B8FCFF', mid: '#45E8F2', base: '#28C5D9', stroke: '#B8FCFF', width: 1.4 },
};

export function CustomExerciseBodyMap({
  side,
  roles,
  onMusclePress,
  width = 196,
  secondaryLook = 'dashed',
}: {
  side: BodySide;
  roles: MuscleRoles;
  onMusclePress?: (muscleId: MuscleId) => void;
  width?: number;
  secondaryLook?: 'dashed' | 'cyan';
}) {
  const id = useId().replace(/:/g, '');
  const regions = (side === 'front' ? frontRegions : backRegions).filter((region) => region.group !== 'chest' || side === 'front');
  const body = `url(#${id}-body)`;

  const shape = (region: Region, index: number, mirrored: boolean) => {
    const role = roles[region.group];
    const look: Look = role === 'secondary' && secondaryLook === 'cyan' ? 'secondaryCyan' : role ?? 'none';
    const style = LOOKS[look];
    return (
      <Path
        key={`${mirrored ? 'r' : 'l'}-${region.group}-${index}`}
        d={region.path}
        transform={mirrored ? MIRROR : undefined}
        fill={`url(#${id}-${look})`}
        stroke={style.stroke}
        strokeOpacity={look === 'none' ? 0.92 : 0.75}
        strokeWidth={style.width}
        strokeDasharray={style.dash}
        strokeLinejoin="round"
        onPress={onMusclePress ? () => onMusclePress(region.group) : undefined}
      />
    );
  };

  return (
    <Svg width={width} height={(width * 500) / 280} viewBox="0 0 280 500">
      <Defs>
        <LinearGradient id={`${id}-body`} x1="0" y1="0.25" x2="1" y2="0.65">
          <Stop offset="0" stopColor="#66736A" />
          <Stop offset="0.28" stopColor="#39443C" />
          <Stop offset="0.68" stopColor="#263129" />
          <Stop offset="1" stopColor="#141C17" />
        </LinearGradient>
        {(Object.keys(LOOKS) as Look[]).map((look) => (
          <LinearGradient key={look} id={`${id}-${look}`} x1="0" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor={LOOKS[look].hi} />
            <Stop offset="0.32" stopColor={LOOKS[look].mid} />
            <Stop offset="1" stopColor={LOOKS[look].base} />
          </LinearGradient>
        ))}
      </Defs>
      <Ellipse cx="140" cy="489" rx="58" ry="5" fill="#6DEB59" opacity={0.09} />
      <Path d={LEG} fill={body} stroke="#738177" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={LEG} transform={MIRROR} fill={body} stroke="#738177" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={ARM} fill={body} stroke="#738177" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={ARM} transform={MIRROR} fill={body} stroke="#738177" strokeWidth={1.5} strokeLinejoin="round" />
      <Path d={TORSO} fill={body} stroke="#829087" strokeWidth={1.8} strokeLinejoin="round" />
      {regions.map((region, index) => shape(region, index, false))}
      {regions.map((region, index) => shape(region, index, true))}
      <Circle cx="140" cy="40" r="22" fill={body} stroke="#829087" strokeWidth={1.6} />
      <Path d="M126 60 C129 73 125 79 116 83 L164 83 C155 79 151 73 154 60 Z" fill={body} stroke="#738177" strokeWidth={1.2} />
    </Svg>
  );
}

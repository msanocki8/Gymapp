import { useId } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { muscleVolumeMapColors } from '@/constants/muscle-volume';
import type { Exercise } from '@/constants/exercise-library';
import type { MuscleId, MuscleStatus, MuscleVolume } from '@/lib/muscle-volume';

type MuscleGroup =
  | 'chest'
  | 'upperChest'
  | 'upperBack'
  | 'adductors'
  | 'frontDelts'
  | 'lateralDelts'
  | 'rearDelts'
  | 'triceps'
  | 'biceps'
  | 'forearms'
  | 'traps'
  | 'lats'
  | 'lowerBack'
  | 'abs'
  | 'obliques'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves';
type MuscleRole = 'primary' | 'secondary' | 'inactive';
export type BodyView = 'front' | 'back';

type MuscleRegion = {
  group: MuscleGroup;
  path: string;
};

const matchers: Record<MuscleGroup, RegExp> = {
  chest: /klatka|piersi|pectoral/,
  upperChest: /gorna czesc klatki/,
  upperBack: /gorna czesc plecow|srodek plecow/,
  adductors: /przywodzic/,
  frontDelts: /przedni akton bark|przednia czesc bark|bark.*przod/,
  lateralDelts: /boczny akton bark/,
  rearDelts: /tylny akton bark|tylna czesc bark|bark.*tyl|rotator/,
  triceps: /triceps/,
  biceps: /biceps|ramienn(?!o)/,
  forearms: /przedramion|ramienno-promieniow/,
  traps: /czworobocz|trapezi|srodek plecow|gorna czesc plecow/,
  lats: /najszers|szeroki grzbiet|latissimus/,
  lowerBack: /prostownik.*grzbiet|prostowniki grzbiet|dolna czesc plecow/,
  abs: /brzuch|core|prosty brzucha/,
  obliques: /skosn/,
  glutes: /poslad/,
  quads: /czworoglow|czworoglowe|prostownik kolana|przod uda/,
  hamstrings: /dwuglow|tyl uda|tylna czesc uda|hamstring/,
  calves: /lydk|plaszczkowat/,
};

const colors: Record<MuscleRole, { start: string; end: string; glow: string }> = {
  primary: { start: '#E8FFAA', end: '#79DD20', glow: '#B7FF35' },
  secondary: { start: '#B8FCFF', end: '#28C5D9', glow: '#45E8F2' },
  inactive: { start: '#AFC1BF', end: '#92A9A5', glow: '#A3B7B4' },
};

const volumeColors: Record<MuscleStatus, { fill: string; glow: string }> = {
  'no-stimulus': { fill: muscleVolumeMapColors['no-stimulus'].fill, glow: muscleVolumeMapColors['no-stimulus'].glow },
  below: { fill: muscleVolumeMapColors.below.fill, glow: muscleVolumeMapColors.below.glow },
  'in-range': { fill: muscleVolumeMapColors['in-range'].fill, glow: muscleVolumeMapColors['in-range'].glow },
  warning: { fill: muscleVolumeMapColors.warning.fill, glow: muscleVolumeMapColors.warning.glow },
};
const volumeHighlights: Record<MuscleStatus, string> = {
  'no-stimulus': muscleVolumeMapColors['no-stimulus'].highlight,
  below: muscleVolumeMapColors.below.highlight,
  'in-range': muscleVolumeMapColors['in-range'].highlight,
  warning: muscleVolumeMapColors.warning.highlight,
};

// Half outlines share a vertical axis at x = 160.
const silhouette = `M160 53 L146 53 Q148 75 135 80 L117 85
 C94 88 84 98 82 120 Q74 133 71 155 L62 172
 C48 185 56 206 46 232 Q38 239 36 256 Q35 262 39 258 L45 249 L41 274 Q42 279 46 274 L50 258 L47 279 Q49 283 52 277 L56 258 L55 275 Q57 279 60 274 L63 256 L64 269 Q67 271 68 264 L64 236
 Q85 203 85 185 Q95 168 104 138
 C105 158 118 177 120 198 Q123 213 113 238
 C103 269 101 307 107 340 Q112 364 109 383
 C100 410 105 436 107 459 L105 489 Q103 497 90 508
 Q82 516 85 524 Q90 530 119 527 Q127 526 124 513 L122 494
 C122 459 135 444 133 409 L136 374 Q152 334 153 307
 L158 278 L161 278 Z`;

const head = 'M160 6 C141 6 133 18 135 38 Q129 38 135 50 L139 53 Q143 62 153 67 Q160 71 167 67 Q177 62 181 53 L185 50 Q191 38 185 38 C187 18 179 6 160 6Z';

const arms: MuscleRegion[] = [
  { group: 'lateralDelts', path: 'M112 87 C93 86 83 99 84 124 Q87 121 94 119 Q94 99 112 87Z' },
  { group: 'forearms', path: 'M63 174 Q53 184 53 201 L48 230 Q53 233 55 228 Q70 198 72 185Z' },
  { group: 'forearms', path: 'M82 183 Q72 185 69 199 L56 232 L63 234 Q84 201 82 183Z' },
];

const frontRegions: MuscleRegion[] = [
  ...arms,
  { group: 'traps', path: 'M145 70 Q136 82 118 85 L153 95Z' },
  { group: 'frontDelts', path: 'M115 87 Q96 95 94 119 C113 117 114 99 127 91Z' },
  { group: 'upperChest', path: 'M159 101 Q149 92 129 92 Q121 95 113 110 Q136 102 159 117Z' },
  { group: 'chest', path: 'M159 117 Q134 103 113 110 L102 122 C108 137 128 150 148 146 Q159 144 159 134Z' },
  { group: 'biceps', path: 'M102 121 C86 119 76 145 73 168 Q72 179 83 172 Q99 157 102 121Z' },
  { group: 'triceps', path: 'M102 139 Q96 163 84 174 L85 181 Q96 161 102 139Z' },
  { group: 'obliques', path: 'M106 133 Q120 146 135 148 L135 171 Q120 159 112 156Z M114 161 L135 174 L135 193 L119 183Z' },
  { group: 'obliques', path: 'M120 188 L135 198 Q139 228 148 245 L117 225 Q123 208 120 188Z' },
  { group: 'abs', path: 'M159 148 Q139 146 138 156 L138 171 L159 167Z' },
  { group: 'abs', path: 'M159 170 L137 174 L138 191 Q146 194 159 190Z' },
  { group: 'abs', path: 'M159 193 Q149 197 138 194 L142 214 L159 215Z' },
  { group: 'abs', path: 'M159 218 L143 216 Q146 236 159 255Z' },
  { group: 'adductors', path: 'M123 243 Q141 252 156 275 Q154 301 144 325 Q141 282 123 243Z' },
  { group: 'quads', path: 'M115 233 Q100 296 112 352 Q110 280 125 256Z' },
  { group: 'quads', path: 'M126 260 C114 286 110 327 120 353 Q127 353 133 328 Q143 301 126 260Z' },
  { group: 'quads', path: 'M141 310 Q140 332 127 351 C123 370 135 372 138 358 Q147 327 141 310Z' },
  { group: 'calves', path: 'M111 384 C99 420 114 451 107 484 L113 483 Q124 418 111 384Z' },
  { group: 'calves', path: 'M130 384 C138 423 125 447 118 467 L119 416 Q120 397 130 384Z' },
];

const backRegions: MuscleRegion[] = [
  ...arms,
  { group: 'traps', path: 'M146 66 L159 72 L159 165 Q151 161 143 126 Q139 104 114 86 Q138 82 146 66Z' },
  { group: 'rearDelts', path: 'M114 88 Q96 96 94 119 Q117 121 132 103Z' },
  { group: 'upperBack', path: 'M134 105 Q142 117 144 135 Q126 133 107 121Z' },
  { group: 'upperBack', path: 'M107 124 Q121 135 145 137 L152 155 Q124 149 107 124Z' },
  { group: 'triceps', path: 'M98 121 Q76 121 71 163 L82 152 Q93 146 98 121Z' },
  { group: 'triceps', path: 'M103 123 L99 126 Q94 146 84 155 Q77 161 81 178 Q94 164 103 123Z' },
  { group: 'lats', path: 'M106 129 Q129 155 152 159 Q140 193 122 209 Q122 186 113 162Z' },
  { group: 'lowerBack', path: 'M158 166 C148 174 150 189 130 206 L157 235Z' },
  { group: 'obliques', path: 'M121 212 L129 207 L142 223 Q129 218 119 226Z' },
  { group: 'glutes', path: 'M117 229 Q138 216 156 236 Q143 232 111 256Z' },
  { group: 'glutes', path: 'M111 260 Q129 240 154 238 Q165 268 148 278 C125 291 110 275 111 260Z' },
  { group: 'adductors', path: 'M146 281 L156 276 Q152 318 140 340Z' },
  { group: 'hamstrings', path: 'M108 267 Q113 280 125 282 Q112 319 113 356 Q102 302 108 267Z' },
  { group: 'hamstrings', path: 'M127 283 Q115 312 117 359 Q124 349 133 364 Q137 319 144 282Z' },
  { group: 'calves', path: 'M111 378 Q102 400 108 438 Q119 444 120 418 L117 397Z' },
  { group: 'calves', path: 'M130 377 Q119 393 121 422 Q121 441 128 438 Q136 411 130 377Z' },
  { group: 'calves', path: 'M109 443 L116 442 L113 482 L108 486Z M119 437 L127 441 L119 477Z' },
];


function normalizeMuscle(value: string) {
  return value.toLocaleLowerCase('pl-PL').replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function getMuscleRoles(exercise: Exercise): Record<MuscleGroup, MuscleRole> {
  const roles = Object.fromEntries(
    (Object.keys(matchers) as MuscleGroup[]).map((group) => [group, 'inactive']),
  ) as Record<MuscleGroup, MuscleRole>;

  const classify = (muscles: string[], role: Exclude<MuscleRole, 'inactive'>) => {
    for (const muscle of muscles) {
      const normalized = normalizeMuscle(muscle);
      if (/^barki?$/.test(normalized)) {
        for (const group of ['frontDelts', 'lateralDelts', 'rearDelts'] as const) {
          if (role === 'primary' || roles[group] !== 'primary') roles[group] = role;
        }
      }
      for (const group of Object.keys(matchers) as MuscleGroup[]) {
        if (matchers[group].test(normalized) && (role === 'primary' || roles[group] !== 'primary')) {
          roles[group] = role;
        }
      }
    }
  };

  classify(exercise.secondaryMuscles ?? [], 'secondary');
  classify(exercise.primaryMuscles ?? [exercise.category], 'primary');
  if (exercise.category === 'Barki' && !exercise.primaryMuscles?.length) {
    roles.frontDelts = 'primary';
    roles.rearDelts = 'primary';
  }
  return roles;
}

export function getBodyView(exercise: Exercise): BodyView {
  const primary = (exercise.primaryMuscles ?? []).map(normalizeMuscle).join(' ');
  if (/czworoglow|prostownik kolana|przod uda/.test(primary)) return 'front';
  if (/dwuglow|tyl uda|hamstring|prostownik.*grzbiet|poslad|lydk|plaszczkowat/.test(primary)) return 'back';
  if (/triceps|najszers|szeroki grzbiet|latissimus|czworobocz|tylny akton bark/.test(primary)) return 'back';
  if (/klatka|piersi|pectoral|biceps|prosty brzucha|skosn/.test(primary)) return 'front';
  if (exercise.category === 'Plecy') return 'back';
  if (exercise.category === 'Triceps') return 'back';
  if (exercise.category === 'Biceps' || exercise.category === 'Przedramię') return 'front';
  if (exercise.category === 'Barki') return /tylny akton|czworobocz/.test(primary) ? 'back' : 'front';
  return 'front';
}

function gradientId(prefix: string, role: MuscleRole) {
  return `${prefix}-${role}`;
}

function volumeGradientId(prefix: string, muscleId: MuscleId) {
  return `${prefix}-volume-${muscleId.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function MuscleShape({
  region,
  roles,
  id,
  volume,
  selected,
  onMuscleSelect,
}: {
  region: MuscleRegion;
  roles: Record<MuscleGroup, MuscleRole>;
  id: string;
  volume?: MuscleVolume;
  selected?: boolean;
  onMuscleSelect?: (muscleId: MuscleId) => void;
}) {
  const role = roles[region.group];
  const fill = volume && volume.status !== 'no-stimulus'
    ? `url(#${volumeGradientId(id, region.group)})`
    : `url(#${gradientId(id, role)})`;
  const outline = {
    d: region.path,
    fill,
    stroke: selected ? '#C3FF58' : '#D7E1E0',
    strokeWidth: selected ? 2.8 : 1.65,
    strokeLinejoin: 'round' as const,
  };
  const label = volume ? `${volume.name}, wykonane serie: ${volume.performedSets}` : undefined;
  const select = onMuscleSelect ? () => onMuscleSelect(region.group) : undefined;

  if (Platform.OS === 'web' && select) {
    return (
      <path
        {...outline}
        role="button"
        aria-label={label}
        aria-pressed={selected}
        tabIndex={0}
        style={{ cursor: 'pointer' }}
        onClick={select}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            select();
          }
        }}
      />
    );
  }
  return <Path {...outline} accessibilityLabel={label} onPress={select} />;
}
export function MuscleEngagementMap({
  exercise,
  view,
  onViewChange,
  volumes,
  selectedMuscleId,
  onMuscleSelect,
  showControls = true,
  compact = false,
}: {
  exercise?: Exercise;
  view: BodyView;
  onViewChange: (view: BodyView) => void;
  volumes?: MuscleVolume[];
  selectedMuscleId?: MuscleId;
  onMuscleSelect?: (muscleId: MuscleId) => void;
  showControls?: boolean;
  compact?: boolean;
}) {
  const id = 'anatomy' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const regions = view === 'front' ? frontRegions : backRegions;
  const roles = exercise
    ? getMuscleRoles(exercise)
    : Object.fromEntries((Object.keys(matchers) as MuscleGroup[]).map((group) => [group, 'inactive'])) as Record<MuscleGroup, MuscleRole>;
  const volumesById = new Map(volumes?.map((volume) => [volume.muscleId, volume]));
  const gradient = (role: MuscleRole) => (
    <LinearGradient id={gradientId(id, role)} x1="0" y1="0" x2="0.8" y2="1">
      <Stop offset="0" stopColor={colors[role].start} />
      <Stop offset="0.5" stopColor={colors[role].glow} />
      <Stop offset="1" stopColor={colors[role].end} />
    </LinearGradient>
  );

  return (
    <View
      style={{ alignItems: 'center', justifyContent: 'center', height: showControls ? 388 : compact ? 294 : 336, width: '100%', marginTop: 10, position: 'relative' }}
    >
      {showControls ? (
        <View
          accessibilityRole="toolbar"
          style={{ position: 'absolute', top: 6, left: 6, right: 6, zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
        >
          <View style={{ borderRadius: 999, borderWidth: 1, borderColor: 'rgba(183,255,53,0.22)', backgroundColor: 'rgba(7,12,9,0.86)', paddingHorizontal: 9, paddingVertical: 6 }}>
            <Text style={{ color: '#D8E6D8', fontSize: 9, fontWeight: '800', letterSpacing: 0.7 }}>
              ({view === 'front' ? 'FRONT' : 'BACK'})
            </Text>
          </View>
          <View style={{ flexDirection: 'row', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(183,255,53,0.24)', backgroundColor: 'rgba(7,12,9,0.9)', padding: 3 }}>
            {(['front', 'back'] as const).map((perspective) => {
              const selected = view === perspective;
              return (
                <Pressable
                  key={perspective}
                  accessibilityRole="button"
                  accessibilityLabel={`Pokaż widok ${perspective === 'front' ? 'z przodu' : 'z tyłu'}`}
                  accessibilityState={{ selected }}
                  onPress={() => onViewChange(perspective)}
                  style={{ minHeight: 34, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 8, backgroundColor: selected ? 'rgba(183,255,53,0.16)' : 'transparent' }}
                >
                  <Text style={{ color: selected ? '#B7FF35' : '#9BA89C', fontSize: 8, fontWeight: '900', letterSpacing: 0.55 }}>
                    {perspective === 'front' ? 'PRZÓD' : 'TYŁ'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <View
        accessible={!onMuscleSelect}
        accessibilityLabel={volumes
          ? `Mapa statusu i liczby wykonanych serii mięśni, widok ${view === 'front' ? 'z przodu' : 'z tyłu'}`
          : `Mapa mięśni dla ćwiczenia ${exercise?.name ?? 'ćwiczenia'}, widok ${view === 'front' ? 'z przodu' : 'z tyłu'}`}
        accessibilityRole={onMuscleSelect ? undefined : "image"}
        style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
      >
        <Svg width="100%" height="100%" viewBox={compact ? "35 0 250 540" : "0 0 320 540"} preserveAspectRatio="xMidYMid meet">
        <Defs>
          {gradient('primary')}
          {gradient('secondary')}
          {gradient('inactive')}
          {Array.from(volumesById.values()).map((volume) => (
            <LinearGradient
              key={volumeGradientId(id, volume.muscleId)}
              id={volumeGradientId(id, volume.muscleId)}
              x1="0"
              y1="0"
              x2="0.8"
              y2="1">
              <Stop offset="0" stopColor={volumeHighlights[volume.status]} />
              <Stop offset="0.32" stopColor={volumeColors[volume.status].glow} />
              <Stop offset="1" stopColor={volumeColors[volume.status].fill} />
            </LinearGradient>
          ))}
        </Defs>
        {['left', 'right'].map((side) => (
          <G key={side} transform={side === 'right' ? 'translate(320 0) scale(-1 1)' : undefined}>
            <Path d={silhouette} fill="#D7E1E0" stroke="#D7E1E0" strokeWidth={2} strokeLinejoin="round" />
            <Path d="M111 363 Q120 355 130 367 Q125 382 116 377Z" fill="#AEC1B9" />
            {regions.map((region, index) => (
              <MuscleShape
                key={`${region.group}-${index}`}
                region={region}
                roles={roles}
                id={id}
                volume={volumesById.get(region.group)}
                selected={selectedMuscleId === region.group}
                onMuscleSelect={onMuscleSelect}
              />
            ))}
          </G>
        ))}
        <Path d={head} fill="#D7E1E0" />
        </Svg>
      </View>
    </View>
  );
}

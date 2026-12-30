import type { ArcadeTrackSelection, SoundtrackTrackId } from '../core/types';
import { FIGURE_TRACK_MAPS } from '../modes/FigureTrackMaps';
import { ARCADE_EXTRA_TRACK_MAPS } from './ArcadeTrackMaps';

export interface SoundtrackTrackDef {
  readonly id: SoundtrackTrackId;
  readonly title: string;
  readonly shortLabel: string;
  readonly artist: string;
  readonly audioFile: string;
  readonly sourceUrl: string;
  readonly licenseLabel: string;
  readonly licenseUrl: string;
  readonly bpm: number;
  readonly audioDurationSec: number;
  readonly audibleDurationSec: number;
  readonly beatTimesSec: readonly number[];
}

export const ARCADE_SOUNDTRACK_TRACKS: readonly SoundtrackTrackDef[] = [
  ARCADE_EXTRA_TRACK_MAPS.jungle_dnb,
  FIGURE_TRACK_MAPS.midnight_waltz,
  FIGURE_TRACK_MAPS.neon_disco,
  FIGURE_TRACK_MAPS.hyper_gala,
  FIGURE_TRACK_MAPS.dance_party,
  FIGURE_TRACK_MAPS.ciclos_infinitos,
];

export const ARCADE_SOUNDTRACK_MAP: Record<SoundtrackTrackId, SoundtrackTrackDef> = {
  jungle_dnb: ARCADE_EXTRA_TRACK_MAPS.jungle_dnb,
  midnight_waltz: FIGURE_TRACK_MAPS.midnight_waltz,
  neon_disco: FIGURE_TRACK_MAPS.neon_disco,
  hyper_gala: FIGURE_TRACK_MAPS.hyper_gala,
  dance_party: FIGURE_TRACK_MAPS.dance_party,
  ciclos_infinitos: FIGURE_TRACK_MAPS.ciclos_infinitos,
};

const VALID_TRACK_IDS = new Set<string>(ARCADE_SOUNDTRACK_TRACKS.map((t) => t.id));

export function getSoundtrackTrackDef(id: SoundtrackTrackId): SoundtrackTrackDef {
  return ARCADE_SOUNDTRACK_MAP[id] ?? ARCADE_EXTRA_TRACK_MAPS.jungle_dnb;
}

export function isValidSoundtrackTrackId(v: unknown): v is SoundtrackTrackId {
  return typeof v === 'string' && VALID_TRACK_IDS.has(v);
}

export function isValidArcadeTrackSelection(v: unknown): v is ArcadeTrackSelection {
  return v === 'playlist' || isValidSoundtrackTrackId(v);
}

export function getNextPlaylistTrack(current: SoundtrackTrackId | null): SoundtrackTrackId {
  if (!current) return ARCADE_SOUNDTRACK_TRACKS[0]?.id ?? 'jungle_dnb';
  const idx = ARCADE_SOUNDTRACK_TRACKS.findIndex((t) => t.id === current);
  if (idx < 0) return ARCADE_SOUNDTRACK_TRACKS[0]?.id ?? 'jungle_dnb';
  const next = ARCADE_SOUNDTRACK_TRACKS[(idx + 1) % ARCADE_SOUNDTRACK_TRACKS.length];
  return next?.id ?? 'jungle_dnb';
}

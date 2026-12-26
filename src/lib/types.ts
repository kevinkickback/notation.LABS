// All entity types are derived from Zod schemas in schemas.ts.
// This eliminates manual sync between type definitions and validation schemas.
export type {
  BackupImportData,
  Character,
  CharacterLink,
  Combo,
  ComboToken,
  CoverImageFit,
  DisplayMode,
  FontFamily,
  Game,
  IconStyle,
  LegacyGame,
  MotionIconStyle,
  NotationColors,
  NotationProfile,
  TokenType,
  UserSettings,
} from './schemas';

export type GameSort =
  | 'name-asc'
  | 'name-desc'
  | 'characters'
  | 'combos'
  | 'modified';

export interface IGDBSearchResult {
  igdbId: number;
  name: string;
  coverImageId: string | null;
  firstReleaseDate: number | null;
}

export interface ImageSearchResult {
  title: string;
  thumbnailUrl: string;
  imageUrl: string;
  width: number;
  height: number;
}

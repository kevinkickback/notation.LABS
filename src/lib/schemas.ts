import { z } from 'zod';

// IDs are lookup keys, not user-authored document content. Bound key/filename
// memory independently from media size and the number of library records.
export const entityIdSchema = z.string().max(4096);
export const mediaFileNameSchema = z.string().max(4096);
export const mediaTypeSchema = z.string().max(255);

export const comboTokenSchema = z.object({
  type: z.enum([
    'direction',
    'motion',
    'button',
    'separator',
    'modifier',
    'repeat-start',
    'repeat-end',
    'unknown',
  ]),
  value: z.string(),
  rawValue: z.string(),
  repeatCount: z.number().optional(),
  repeatLabel: z.string().optional(),
});

export const coverImageFitSchema = z.enum(['fill', 'free']);
export const notationProfileSchema = z.enum(['standard', 'nrs', 'tekken']);
const coverZoomSchema = z.number().min(100).max(200);
const coverPanSchema = z.number().min(0).max(100);
export const externalHttpUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, 'URL must use HTTP or HTTPS and cannot include credentials');

// Legacy backups may retain HTTP resources; new resources follow the desktop opening policy.
export const externalHttpsUrlSchema = externalHttpUrlSchema.pipe(
  z
    .string()
    .refine(
      (value) => new URL(value).protocol === 'https:',
      'URL must use HTTPS and cannot include credentials',
    ),
);

const gameFields = {
  id: entityIdSchema,
  name: z.string(),
  logoImage: z.string().optional(),
  coverZoom: coverZoomSchema.optional(),
  coverPanX: coverPanSchema.optional(),
  coverPanY: coverPanSchema.optional(),
  coverFit: coverImageFitSchema.optional(),
  buttonLayout: z.array(z.string()),
  buttonColors: z.record(z.string(), z.string()).optional(),
  notes: z.string().optional(),
  favorite: z.boolean().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
};

export const gameSchema = z.object({
  ...gameFields,
  notationProfile: notationProfileSchema,
});

export const legacyGameSchema = z.object({
  ...gameFields,
  notationProfile: notationProfileSchema.optional(),
  inputType: z.enum(['numpad', 'button-numbers']).optional(),
});

export const characterLinkSchema = z.object({
  id: entityIdSchema,
  url: externalHttpUrlSchema,
  label: z.string(),
});

export const characterSchema = z.object({
  id: entityIdSchema,
  gameId: entityIdSchema,
  name: z.string(),
  portraitImage: z.string().optional(),
  portraitZoom: coverZoomSchema.optional(),
  portraitPanX: coverPanSchema.optional(),
  portraitPanY: coverPanSchema.optional(),
  portraitFit: coverImageFitSchema.optional(),
  notes: z.string().optional(),
  favorite: z.boolean().optional(),
  links: z.array(characterLinkSchema).optional(),
  portraitOrientation: z.enum(['landscape', 'portrait']).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const comboSchema = z.object({
  id: entityIdSchema,
  characterId: entityIdSchema,
  name: z.string(),
  notation: z.string(),
  parsedNotation: z.array(comboTokenSchema),
  description: z.string().optional(),
  difficulty: z.number().optional(),
  damage: z.string().optional(),
  meterCost: z.string().optional(),
  tags: z.array(z.string()),
  demoUrl: z.string().optional(),
  demoFileName: z.string().optional(),
  demoVideoTitle: z.string().optional(),
  notes: z.string().optional(),
  outdated: z.boolean().optional(),
  sortOrder: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const settingsSchema = z.object({
  colorTheme: z.enum(['light', 'dark']),
  showArtworkBackground: z.boolean().optional(),
  fontFamily: z.enum([
    'system-ui',
    'jetbrains-mono',
    'verdana',
    'space-grotesk',
  ]),
  notationColors: z
    .object({
      direction: z.string(),
      separator: z.string(),
    })
    .catchall(z.string()),
  displayMode: z.enum(['colored-text', 'visual-icons']),
  iconStyle: z.enum(['round', 'square', 'hexagon']),
  iconSeparatorStyle: z.enum(['inline', 'connected']).optional(),
  comboScale: z.number(),
  autoUpdate: z.boolean(),
  confirmBeforeDelete: z.boolean(),
  videoPlayerSize: z.enum(['sm', 'md', 'lg', 'xl']),
  gameCardSize: z.number(),
  characterCardSize: z.number(),
  // Retained at ingestion so saved preferences from earlier versions can migrate.
  notesDefaultOpen: z.boolean().optional(),
  notesOverrides: z.array(z.string()).optional(),
  notebookOpenPages: z.array(z.string()).optional(),
  notebookDocked: z.boolean().optional(),
  notebookDockSide: z.enum(['left', 'right']).optional(),
  notebookFloatingPosition: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
    })
    .nullable()
    .optional(),
  notebookFloatingSize: z
    .object({
      width: z.number().int().min(320).max(800),
      height: z.number().int().min(280).max(1000),
    })
    .nullable()
    .optional(),
  notebookDockWidth: z.number().int().min(320).max(600).optional(),
  parsedNotationVersion: z.number().int().nonnegative().default(0),
  accentColor: z.string().optional(),
  characterCardOrientation: z
    .enum(['landscape', 'portrait'])
    .default('landscape'),
  motionIconStyle: z.enum(['joystick', 'arrows']).default('joystick'),
});

export const videoHeaderSchema = z.object({
  id: entityIdSchema,
  fileName: mediaFileNameSchema,
  mimeType: mediaTypeSchema,
});

const demoVideoSchema = videoHeaderSchema
  .extend({
    dataBase64: z.string().optional(),
    path: z.string().optional(),
  })
  .refine((video) => Boolean(video.dataBase64 || video.path), {
    message: 'Each demo video must include either dataBase64 or path',
  });

export const importDataSchema = z.object({
  version: z.number().int().min(1).max(3),
  exported: z.string(),
  games: z.array(legacyGameSchema).optional(),
  characters: z.array(characterSchema).optional(),
  combos: z.array(comboSchema).optional(),
  settings: settingsSchema.optional(),
  demoVideos: z.array(demoVideoSchema).optional(),
});

// Derived TypeScript types — single source of truth
export type ComboToken = z.infer<typeof comboTokenSchema>;
export type TokenType = ComboToken['type'];
export type BackupImportData = z.infer<typeof importDataSchema>;
export type Game = z.infer<typeof gameSchema>;
export type LegacyGame = z.infer<typeof legacyGameSchema>;
export type CharacterLink = z.infer<typeof characterLinkSchema>;
export type CoverImageFit = z.infer<typeof coverImageFitSchema>;
export type NotationProfile = z.infer<typeof notationProfileSchema>;
export type Character = z.infer<typeof characterSchema>;
export type Combo = z.infer<typeof comboSchema>;
export type UserSettings = z.infer<typeof settingsSchema>;
export type NotationColors = UserSettings['notationColors'];
export type FontFamily = UserSettings['fontFamily'];
export type DisplayMode = UserSettings['displayMode'];
export type IconStyle = UserSettings['iconStyle'];
export type MotionIconStyle = UserSettings['motionIconStyle'];

import { z } from 'zod';

export const createCampaignSchema = z.object({
  title: z.string().trim().min(3, 'Title needs at least 3 characters.').max(150),
  description: z.string().max(5000).nullable().optional(),
  storyBackground: z.string().max(10000).nullable().optional(),
  systemId: z.number().int().positive(),
  genreId: z.number().int().positive(),
  difficulty: z.enum(['beginner', 'standard', 'hard', 'deadly']).default('standard'),
  maxPlayers: z.number().int().min(1).max(20).default(5),
  requirements: z.string().max(2000).nullable().optional(),
  preferredExperience: z
    .enum(['any', 'newcomer', 'casual', 'experienced', 'veteran'])
    .default('any'),
  visibility: z.enum(['public', 'private']).default('public'),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export const campaignStatusSchema = z.object({
  status: z.enum(['draft', 'recruiting', 'active', 'paused', 'completed', 'archived']),
});

export const recruitmentSchema = z.object({
  recruitmentOpen: z.boolean(),
});

export const createChapterSchema = z.object({
  title: z.string().trim().min(1).max(150),
  summary: z.string().max(3000).nullable().optional(),
  status: z.enum(['upcoming', 'active', 'completed']).default('upcoming'),
});

export const updateChapterSchema = createChapterSchema.partial();

export const reorderChaptersSchema = z.object({
  chapterIds: z.array(z.number().int().positive()).min(1),
});

export const updateMemberSchema = z.object({
  role: z.enum(['player', 'co_gm', 'spectator']).optional(),
  characterId: z.number().int().positive().nullable().optional(),
});

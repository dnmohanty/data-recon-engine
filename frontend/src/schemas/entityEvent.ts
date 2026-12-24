import { z } from 'zod';

export const entityStateSchema = z.enum(['NEW', 'VERIFIED']);
export const matchTypeSchema = z.enum(['EXACT', 'SEMANTIC', 'CREATED']);

export const entityRecordSchema = z.object({
  id: z.string().min(1),
  businessKey: z.string().min(1),
  state: entityStateSchema,
  reputation: z.number().min(0).max(10),
  sourceNames: z.array(z.string()),
  lastMatchScore: z.number().min(0).max(1).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const entitiesResponseSchema = z.object({
  entities: z.array(entityRecordSchema),
});

export const entityEventSchema = z.object({
  eventId: z.string().min(1).optional(),
  id: z.string().min(1),
  businessKey: z.string().min(1).optional(),
  state: entityStateSchema,
  reputation: z.number().min(0).max(10),
  sourceName: z.string().optional(),
  sourceNames: z.array(z.string()).optional(),
  matchScore: z.number().min(0).max(1).nullable().optional(),
  matchType: matchTypeSchema.optional(),
  updatedAt: z.string().optional(),
});

export const reviewItemSchema = z.object({
  id: z.string().min(1),
  candidateEntityId: z.string().min(1),
  targetEntityId: z.string().min(1),
  candidateKey: z.string().min(1),
  targetKey: z.string().min(1),
  candidateName: z.string().min(1),
  targetName: z.string().min(1),
  targetState: entityStateSchema,
  targetReputation: z.number().min(0).max(10),
  similarity: z.number().min(0).max(1),
  status: z.string(),
  createdAt: z.string(),
});

export const reviewQueueResponseSchema = z.object({
  items: z.array(reviewItemSchema),
});

export const thresholdPairSchema = z.object({
  id: z.number().int().positive(),
  a: z.string(),
  b: z.string(),
  normalizedA: z.string(),
  normalizedB: z.string(),
  shouldMatch: z.boolean(),
  similarity: z.number().min(0).max(1),
});

export const thresholdPairsResponseSchema = z.object({
  currentThreshold: z.number().min(0).max(1),
  pairs: z.array(thresholdPairSchema),
});

export type EntityState = z.infer<typeof entityStateSchema>;
export type MatchType = z.infer<typeof matchTypeSchema>;
export type EntityRecord = z.infer<typeof entityRecordSchema>;
export type EntityEvent = z.infer<typeof entityEventSchema>;
export type ReviewItem = z.infer<typeof reviewItemSchema>;
export type ThresholdPair = z.infer<typeof thresholdPairSchema>;
export type ThresholdPairsResponse = z.infer<
  typeof thresholdPairsResponseSchema
>;

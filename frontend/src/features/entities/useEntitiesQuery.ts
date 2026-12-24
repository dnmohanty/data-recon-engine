'use client';

import { useQuery } from '@tanstack/react-query';
import { API_URL } from '@/lib/config';
import {
  entitiesResponseSchema,
  type EntityRecord,
} from '@/schemas/entityEvent';

export const ENTITIES_QUERY_KEY = ['entities'] as const;

export async function fetchEntities(): Promise<EntityRecord[]> {
  const res = await fetch(`${API_URL}/entities`);
  if (!res.ok) {
    throw new Error(`Failed to load entities (${res.status})`);
  }
  const json: unknown = await res.json();
  return entitiesResponseSchema.parse(json).entities;
}

export function useEntitiesQuery() {
  return useQuery({
    queryKey: ENTITIES_QUERY_KEY,
    queryFn: fetchEntities,
  });
}

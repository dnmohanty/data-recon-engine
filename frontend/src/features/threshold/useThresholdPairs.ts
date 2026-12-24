'use client';

import { useQuery } from '@tanstack/react-query';
import { API_URL } from '@/lib/config';
import {
  thresholdPairsResponseSchema,
  type ThresholdPairsResponse,
} from '@/schemas/entityEvent';

export const THRESHOLD_PAIRS_QUERY_KEY = ['threshold-pairs'] as const;

export async function fetchThresholdPairs(): Promise<ThresholdPairsResponse> {
  const res = await fetch(`${API_URL}/threshold/pairs`);
  if (!res.ok) {
    throw new Error(`Failed to load threshold dataset (${res.status})`);
  }
  const json: unknown = await res.json();
  return thresholdPairsResponseSchema.parse(json);
}

export function useThresholdPairsQuery() {
  return useQuery({
    queryKey: THRESHOLD_PAIRS_QUERY_KEY,
    queryFn: fetchThresholdPairs,
    staleTime: 300_000,
  });
}

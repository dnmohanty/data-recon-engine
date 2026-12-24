'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ENTITIES_QUERY_KEY } from '@/features/entities/useEntitiesQuery';
import { API_URL } from '@/lib/config';
import {
  reviewQueueResponseSchema,
  type ReviewItem,
} from '@/schemas/entityEvent';

export const REVIEW_QUEUE_QUERY_KEY = ['review-queue'] as const;

export async function fetchReviewQueue(): Promise<ReviewItem[]> {
  const res = await fetch(`${API_URL}/review-queue`);
  if (!res.ok) {
    throw new Error(`Failed to load review queue (${res.status})`);
  }
  const json: unknown = await res.json();
  return reviewQueueResponseSchema.parse(json).items;
}

export function useReviewQueueQuery() {
  return useQuery({
    queryKey: REVIEW_QUEUE_QUERY_KEY,
    queryFn: fetchReviewQueue,
  });
}

export function useSeedReviewDemoMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_URL}/review-queue/demo`, {
        method: 'POST',
      });
      if (!res.ok) {
        const text = (await res.text()).trim();
        throw new Error(
          `Failed to seed review pairs (${res.status}): ${text || res.statusText}`
        );
      }
      return res.json() as Promise<{ created: number }>;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REVIEW_QUEUE_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ENTITIES_QUERY_KEY });
    },
  });
}

type ReviewDecisionVars = {
  id: string;
  decision: 'approve' | 'reject';
};

export function useReviewDecisionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, decision }: ReviewDecisionVars) => {
      const res = await fetch(`${API_URL}/review-queue/${id}/${decision}`, {
        method: 'POST',
      });
      if (!res.ok) {
        const text = (await res.text()).trim();
        throw new Error(
          `Failed to ${decision} match (${res.status}): ${text || res.statusText}`
        );
      }
      return res.json();
    },
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: REVIEW_QUEUE_QUERY_KEY });
      const previous =
        queryClient.getQueryData<ReviewItem[]>(REVIEW_QUEUE_QUERY_KEY) ?? [];
      queryClient.setQueryData<ReviewItem[]>(REVIEW_QUEUE_QUERY_KEY, (curr) =>
        (curr ?? []).filter((item) => item.id !== id)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(REVIEW_QUEUE_QUERY_KEY, context.previous);
      }
    },
    onSettled: (_data, _error, vars) => {
      void queryClient.invalidateQueries({ queryKey: REVIEW_QUEUE_QUERY_KEY });
      if (vars.decision === 'approve') {
        void queryClient.invalidateQueries({ queryKey: ENTITIES_QUERY_KEY });
      }
    },
  });
}

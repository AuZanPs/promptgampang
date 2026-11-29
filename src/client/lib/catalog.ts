import type { Category, ProductKind } from './api'
import { CATEGORY_IDS } from './api'

export type CategoryInfo = { id: Category; label: string; blurb: string }

export const CATEGORIES: readonly CategoryInfo[] = [
  {
    id: 'marketing',
    label: 'Marketing',
    blurb: 'Launches, ads, captions and campaigns that sell.',
  },
  {
    id: 'writing',
    label: 'Writing',
    blurb: 'Drafts, edits and a voice that still sounds like you.',
  },
  {
    id: 'business',
    label: 'Business',
    blurb: 'Plans, pitches, investor updates and operations.',
  },
  {
    id: 'design',
    label: 'Design',
    blurb: 'Creative briefs, image prompts and art direction.',
  },
  {
    id: 'coding',
    label: 'Coding',
    blurb: 'Reviews, refactors, tests and documentation.',
  },
  {
    id: 'education',
    label: 'Education',
    blurb: 'Lesson plans, quizzes and study guides.',
  },
]

export function isCategory(
  value: string | null | undefined,
): value is Category {
  return CATEGORY_IDS.some((id) => id === value)
}

export function categoryLabel(id: Category): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id
}

export const KIND_LABEL: Record<ProductKind, string> = {
  prompt: 'Prompt',
  pack: 'Pack',
}

export const KIND_DELIVERY: Record<ProductKind, string> = {
  prompt: 'A single prompt, revealed as text in your library.',
  pack: 'A prompt pack, delivered as a .zip download.',
}

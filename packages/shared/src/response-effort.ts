export type ResponseEffort = 'low' | 'medium' | 'high' | 'custom';

/** Runtime budgets, not model-native reasoning levels. Custom preserves existing settings. */
export const RESPONSE_EFFORT_PRESETS = {
  low: { contextLength: 4096, maxOutputTokens: 512, topK: 2 },
  medium: { contextLength: 8192, maxOutputTokens: 1024, topK: 5 },
  high: { contextLength: 16384, maxOutputTokens: 2048, topK: 8 }
} as const;

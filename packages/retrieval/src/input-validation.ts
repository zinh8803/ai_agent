import { ValidationError, type RetrievalOptions } from '@zinh8803/shared';

/** Bound direct SDK inputs too: HTTP validation is not the only entry point. */
export function validateRetrievalOptions(options: RetrievalOptions): void {
  for (const name of ['topK', 'candidateCount'] as const) {
    const value = options[name];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 1 || value > 1000)) {
      throw new ValidationError(`${name} must be an integer between 1 and 1000.`);
    }
  }
  if (options.relevanceThreshold !== undefined && !Number.isFinite(options.relevanceThreshold)) {
    throw new ValidationError('relevanceThreshold must be finite.');
  }
}

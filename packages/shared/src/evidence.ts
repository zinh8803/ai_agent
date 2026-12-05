import type { RetrievedChunk } from './types.js';
import type { VerifiedCitationsResult } from './ports.js';

export interface EvidenceInput {
  knowledgeBaseId: string;
  question: string;
  chunks: RetrievedChunk[];
}
export interface EvidenceAssessment {
  sufficient: boolean;
  chunks: RetrievedChunk[];
  issues: string[];
}
export interface AnswerAssessment {
  supported: boolean;
  issues: string[];
  verification: VerifiedCitationsResult;
}
export interface EvidenceValidatorPort {
  beforeGeneration(input: EvidenceInput): EvidenceAssessment;
  afterGeneration(input: EvidenceInput & { answer: string }): AnswerAssessment;
}
export interface QueryRewriterPort {
  rewrite(input: {
    question: string;
    previousQueries: readonly string[];
    signal?: AbortSignal;
  }): Promise<string | null>;
}

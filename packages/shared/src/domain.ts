import type { DomainClassification, KnowledgeBase, LanguageCode, RetrievedChunk } from './types.js';

export interface DomainGuardInput {
  question: string;
  knowledgeBase: Pick<KnowledgeBase, 'id' | 'name' | 'domain'>;
  strictDomainMode: boolean;
  allowGeneralKnowledge: boolean;
  language: LanguageCode;
  /** Undefined before retrieval; an empty array means retrieval found no evidence. */
  retrievedChunks?: readonly RetrievedChunk[];
}

export interface DomainGuardResult {
  classification: DomainClassification;
  action: 'continue' | 'respond';
  message: string | null;
}

export interface DomainGuardPort {
  evaluate(input: DomainGuardInput): DomainGuardResult;
}

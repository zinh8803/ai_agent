import { normalizeQuestion } from './question-interpreter.js';
import type {
  DomainClassification,
  DomainGuardInput,
  DomainGuardPort,
  DomainGuardResult
} from '@zinh8803/shared';

const STOP_WORDS = new Set(
  'a an the is are how what why when where do does can could would should please explain tell me about in on of to for and or with this that it i you your framework tôi bạn là và của có không cho về trong cách làm thế nào gì hãy giúp với được một các những này đó'.split(
    ' '
  )
);

function normalize(value: string): string {
  return value
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim();
}

function terms(value: string): Set<string> {
  return new Set(
    normalize(value)
      .split(/\s+/u)
      .filter((term) => term && !STOP_WORDS.has(term))
  );
}

/** Offline lexical policy, not a semantic classifier or a confidence score.
 * Unknown scope is deferred until retrieval; callers can inject another DomainGuardPort.
 */
export class DomainGuard implements DomainGuardPort {
  public evaluate(input: DomainGuardInput): DomainGuardResult {
    const question = normalize(normalizeQuestion(input.question));
    const social = question.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gu, 'd').replace(/\s+/gu, ' ').trim();
    let classification: DomainClassification;
    if (
      /^(?:(?:xin )?chao(?: ban| bot| em| anh)?|hi|hello|hey|good morning|cam on(?: ban| nhieu| rat nhieu)?|thanks(?: a lot)?|thank you(?: very much)?|tam biet|bye|ok|okay|oke)(?: (?:a|nhe|nha|nhe ban))?$/u.test(social)
    ) {
      classification = 'conversational';
    } else if (
      !question ||
      /^(help|help me|explain|explain this|what about it|tell me more|giúp tôi|giải thích|giải thích thêm|là sao|cái này|thế còn cái đó)$/u.test(
        question
      )
    ) {
      classification = 'ambiguous';
    } else {
      const queryTerms = terms(question);
      const domainTerms = terms(
        input.knowledgeBase.domain === 'general' ? '' : input.knowledgeBase.domain
      );
      const explicitDomain = [...domainTerms].some((term) => queryTerms.has(term));
      const evidence = input.retrievedChunks?.some(
        ({ chunk, source }) =>
          chunk.knowledgeBaseId === input.knowledgeBase.id &&
          chunk.content.trim().length > 0 &&
          (source !== 'keyword' ||
            [...terms(`${chunk.heading ?? ''} ${chunk.content}`)].some((term) =>
              queryTerms.has(term)
            ))
      );
      if (evidence) classification = 'in_domain';
      else if (input.retrievedChunks === undefined) classification = 'in_domain';
      else if (explicitDomain || domainTerms.size === 0) classification = 'insufficient_knowledge';
      else classification = 'out_of_domain';
    }

    const shouldRespond =
      classification === 'conversational' ||
      classification === 'ambiguous' ||
      (classification !== 'in_domain' && (input.strictDomainMode || !input.allowGeneralKnowledge));
    return {
      classification,
      action: shouldRespond ? 'respond' : 'continue',
      message: shouldRespond ? this.message(classification, input) : null
    };
  }

  private message(classification: DomainClassification, input: DomainGuardInput): string {
    const scope = input.knowledgeBase.domain && input.knowledgeBase.domain !== 'general' ? input.knowledgeBase.domain : input.knowledgeBase.name;
    const en = input.language === 'en';
    switch (classification) {
      case 'conversational': {
        const social = normalizeQuestion(input.question).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        if (/cam on|thank|tks|thx/u.test(social)) return en ? 'You’re welcome! What else would you like to know?' : 'Không có gì! Bạn cần mình hỗ trợ thêm điều gì không?';
        if (/tam biet|bye/u.test(social)) return en ? 'Goodbye! See you next time.' : 'Tạm biệt bạn! Hẹn gặp lại.';
        if (/^(ok|okay|oke)/u.test(social)) return en ? 'Got it. Let me know if you need more help.' : 'Được nhé. Bạn cần hỗ trợ thêm cứ nhắn mình.';
        return en
          ? `Hello! I can help with ${scope}.`
          : `Xin chào! Tôi có thể hỗ trợ kiến thức về ${scope}.`;
      }
      case 'ambiguous':
        return en
          ? 'Please clarify your question and the topic you need help with.'
          : 'Vui lòng làm rõ câu hỏi và chủ đề bạn cần hỗ trợ.';
      case 'out_of_domain':
        return en
          ? `I am configured to help with ${scope}. This question is outside my current knowledge scope.`
          : `Tôi được cấu hình để hỗ trợ kiến thức về ${scope}. Câu hỏi này nằm ngoài phạm vi kiến thức hiện tại.`;
      default:
        return en
          ? `Insufficient information in Knowledge Base "${input.knowledgeBase.name}" to answer this question based on available documents.`
          : `Không tìm thấy đủ thông tin trong kho kiến thức "${input.knowledgeBase.name}" để trả lời câu hỏi này dựa trên các tài liệu hiện có.`;
    }
  }
}
export * from './domain-pack.js';
export * from './pack-directory.js';

export * from './question-interpreter.js';

export class LkaError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly userGuidance: string | null;
  public readonly details: Record<string, unknown> | null;

  constructor(params: {
    code: string;
    message: string;
    statusCode?: number;
    userGuidance?: string | null;
    details?: Record<string, unknown> | null;
    cause?: unknown;
  }) {
    super(params.message, params.cause ? { cause: params.cause } : undefined);
    this.name = new.target.name;
    this.code = params.code;
    this.statusCode = params.statusCode ?? 500;
    this.userGuidance = params.userGuidance ?? null;
    this.details = params.details ?? null;
  }
}

export class ValidationError extends LkaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super({
      code: 'VALIDATION_ERROR',
      message,
      statusCode: 400,
      details: details ?? null
    });
  }
}

export class NotFoundError extends LkaError {
  constructor(entity: string, id: string) {
    super({
      code: 'NOT_FOUND',
      message: `${entity} not found: ${id}`,
      statusCode: 404,
      details: { entity, id }
    });
  }
}

export class DuplicateDocumentError extends LkaError {
  constructor(knowledgeBaseId: string, existingDocumentId: string, sha256: string) {
    super({
      code: 'DUPLICATE_DOCUMENT',
      message: `Document with identical content already exists in Knowledge Base (${existingDocumentId}).`,
      statusCode: 409,
      details: { knowledgeBaseId, existingDocumentId, sha256 }
    });
  }
}

export class OllamaUnavailableError extends LkaError {
  constructor(baseUrl: string, cause?: unknown) {
    super({
      code: 'OLLAMA_UNAVAILABLE',
      message: `Cannot connect to Ollama at ${baseUrl}.`,
      statusCode: 503,
      userGuidance:
        'Vui lòng cài đặt Ollama (https://ollama.com/download) và khởi động dịch vụ bằng lệnh `ollama serve`, hoặc chuyển sang Lite Mode (`--lite`) để tìm kiếm không cần LLM.',
      details: { baseUrl },
      cause
    });
  }
}

export class ModelNotFoundError extends LkaError {
  constructor(modelName: string) {
    super({
      code: 'MODEL_NOT_FOUND',
      message: `Model "${modelName}" has not been downloaded in Ollama.`,
      statusCode: 404,
      userGuidance: `Chạy lệnh \`ollama pull ${modelName}\` để tải model, hoặc truyền xác nhận tải model khi được hỏi.`,
      details: { modelName }
    });
  }
}

export class ConsentRequiredError extends LkaError {
  constructor(action: string, guidance: string) {
    super({
      code: 'CONSENT_REQUIRED',
      message: `User confirmation is required before performing action: ${action}`,
      statusCode: 400,
      userGuidance: guidance,
      details: { action }
    });
  }
}

export class ExecutionCancelledError extends LkaError {
  constructor(message = 'Execution was cancelled by user or AbortSignal.') {
    super({
      code: 'EXECUTION_CANCELLED',
      message,
      statusCode: 499
    });
  }
}

export class ExecutionTimeoutError extends LkaError {
  constructor(timeoutMs: number) {
    super({
      code: 'EXECUTION_TIMEOUT',
      message: `Execution exceeded timeout limit of ${timeoutMs}ms.`,
      statusCode: 504,
      details: { timeoutMs }
    });
  }
}

export class SecurityError extends LkaError {
  constructor(message: string, details?: Record<string, unknown>) {
    super({
      code: 'SECURITY_VIOLATION',
      message,
      statusCode: 403,
      details: details ?? null
    });
  }
}

export class VectorModelMismatchError extends LkaError {
  constructor(knowledgeBaseId: string, existingModel: string, requestedModel: string) {
    super({
      code: 'VECTOR_MODEL_MISMATCH',
      message: `Knowledge Base "${knowledgeBaseId}" is indexed with embedding model "${existingModel}", which is incompatible with "${requestedModel}". Rebuild the vector index before searching or inserting.`,
      statusCode: 409,
      userGuidance:
        'Khi thay đổi embedding model, vui lòng chạy lệnh rebuild vector index cho Knowledge Base để không trộn các vector không tương thích.',
      details: { knowledgeBaseId, existingModel, requestedModel }
    });
  }
}

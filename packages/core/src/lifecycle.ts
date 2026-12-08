import {
  type EventManagerPort,
  type RunRepository,
  type RuntimeState,
  ValidationError,
  nowIso
} from '@zinh8803/shared';

const ALLOWED_TRANSITIONS: Record<RuntimeState, ReadonlySet<RuntimeState>> = {
  Idle: new Set(['Initializing']),
  Initializing: new Set(['Analyzing', 'Retrieving', 'Failed', 'Cancelled']),
  Analyzing: new Set(['Retrieving', 'Completed', 'Failed', 'Cancelled']),
  Retrieving: new Set(['Evaluating', 'Failed', 'Cancelled']),
  Evaluating: new Set(['Retrieving', 'Generating', 'Completed', 'Failed', 'Cancelled']),
  Generating: new Set(['Validating', 'Failed', 'Cancelled']),
  Validating: new Set(['Generating', 'Completed', 'Failed', 'Cancelled']),
  Completed: new Set([]),
  Failed: new Set([]),
  Cancelled: new Set([])
};

export class ExecutionLifecycle {
  private currentState: RuntimeState = 'Idle';

  constructor(
    private readonly runId: string,
    private readonly runRepo: RunRepository,
    private readonly events: EventManagerPort
  ) {}

  public getState(): RuntimeState {
    return this.currentState;
  }

  public transitionTo(
    nextState: RuntimeState,
    extra?: {
      retrievalAttempts?: number;
      toolCallCount?: number;
      promptTokens?: number | null;
      completionTokens?: number | null;
      durationMs?: number | null;
      errorMessage?: string | null;
    }
  ): void {
    if (this.currentState === nextState) {
      return;
    }

    const allowed = ALLOWED_TRANSITIONS[this.currentState];
    if (!allowed.has(nextState)) {
      throw new ValidationError(
        `Invalid runtime state transition: ${this.currentState} -> ${nextState}`
      );
    }

    const previousState = this.currentState;
    this.currentState = nextState;

    this.runRepo.updateStatus({
      runId: this.runId,
      status: nextState,
      ...extra
    });

    this.events.emit({
      type: 'state_changed',
      runId: this.runId,
      timestamp: nowIso(),
      data: {
        previousState,
        state: nextState
      }
    });
  }
}

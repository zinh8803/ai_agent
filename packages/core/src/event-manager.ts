import type { EventManagerPort, RuntimeEvent, RuntimeEventListener } from '@zinh8803/shared';

export class EventManager implements EventManagerPort {
  private readonly listeners = new Set<RuntimeEventListener>();

  public emit(event: RuntimeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Isolate listener failures so subscribers never break runtime execution
      }
    }
  }

  public subscribe(listener: RuntimeEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

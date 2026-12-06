const OPEN_TAG = '<think>';
const CLOSE_TAG = '</think>';

export function stripThinkingTags(input: string): string {
  return input.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim();
}

/**
 * Stateful streaming filter that removes `<think>...</think>` private chain-of-thought blocks
 * even when opening or closing tags are split across multiple streamed token deltas.
 */
export class StreamingThinkingFilter {
  private buffer = '';
  private insideThink = false;
  private startedVisibleOutput = false;

  public push(chunk: string): string {
    if (!chunk) {
      return '';
    }

    this.buffer += chunk;
    let output = '';

    while (this.buffer.length > 0) {
      if (this.insideThink) {
        const closeIdx = this.buffer.toLowerCase().indexOf(CLOSE_TAG);
        if (closeIdx !== -1) {
          this.buffer = this.buffer.slice(closeIdx + CLOSE_TAG.length);
          this.insideThink = false;
          if (!this.startedVisibleOutput) {
            this.buffer = this.buffer.replace(/^\s+/, '');
          }
          continue;
        }

        // Keep potential partial `</think>` suffix in buffer
        const keepLen = this.partialSuffixMatchLength(this.buffer, CLOSE_TAG);
        this.buffer = keepLen > 0 ? this.buffer.slice(this.buffer.length - keepLen) : '';
        break;
      } else {
        const openIdx = this.buffer.toLowerCase().indexOf(OPEN_TAG);
        if (openIdx !== -1) {
          output += this.buffer.slice(0, openIdx);
          this.buffer = this.buffer.slice(openIdx + OPEN_TAG.length);
          this.insideThink = true;
          continue;
        }

        // Keep potential partial `<think>` suffix in buffer
        const keepLen = this.partialSuffixMatchLength(this.buffer, OPEN_TAG);
        if (keepLen > 0) {
          output += this.buffer.slice(0, this.buffer.length - keepLen);
          this.buffer = this.buffer.slice(this.buffer.length - keepLen);
        } else {
          output += this.buffer;
          this.buffer = '';
        }
        break;
      }
    }

    if (!this.startedVisibleOutput && output.length > 0) {
      output = output.replace(/^\s+/, '');
      if (output.length > 0) {
        this.startedVisibleOutput = true;
      }
    }

    return output;
  }

  public flush(): string {
    if (this.insideThink) {
      this.buffer = '';
      return '';
    }
    const remaining = this.buffer;
    this.buffer = '';
    if (!this.startedVisibleOutput && remaining.length > 0) {
      return remaining.replace(/^\s+/, '');
    }
    return remaining;
  }

  private partialSuffixMatchLength(text: string, tag: string): number {
    const maxCheck = Math.min(text.length, tag.length - 1);
    for (let len = maxCheck; len >= 1; len--) {
      if (text.toLowerCase().endsWith(tag.slice(0, len))) {
        return len;
      }
    }
    return 0;
  }
}

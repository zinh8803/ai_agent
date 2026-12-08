import { z } from 'zod';
import { ToolRegistry } from '@zinh8803/sdk';

const registry = new ToolRegistry();
registry.register({
  name: 'lookup_manual',
  description: 'Look up a section in a caller-owned manual',
  inputSchema: z.object({ section: z.enum(['installation', 'backup']) }),
  outputSchema: z.object({ text: z.string() }),
  permission: 'read',
  timeoutMs: 1000,
  async execute(input) {
    return {
      text:
        input.section === 'backup'
          ? 'Stop the runtime and copy the entire data directory.'
          : 'Run pnpm install, pnpm build, pnpm start.'
    };
  }
});
console.log(
  await registry.execute(
    'lookup_manual',
    { section: 'backup' },
    {
      knowledgeBaseId: 'caller-owned-manual',
      enabledTools: ['lookup_manual']
    }
  )
);
// For an Agent: register on runtime.tools, add the tool name to agent.enabledTools,
// then pass an explicit toolCalls plan to runtime.ask(). Custom results are not
// automatically trusted as citation evidence; retrieval sources must exist in the KB.

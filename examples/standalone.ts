import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lka-example-'));
const runtime = createLocalKnowledgeRuntime({ dataDir });
try {
  const kb = runtime.createKnowledgeBase({ name: 'Local guide' });
  await runtime.importDocumentBuffer({
    knowledgeBaseId: kb.id,
    filename: 'guide.md',
    content: Buffer.from('# Local guide\n\nThe runtime port is 4317.')
  });
  const agent = runtime.createAgent({
    name: 'Guide',
    knowledgeBaseId: kb.id,
    mode: 'lite',
    language: 'en'
  });
  const unsubscribe = runtime.subscribeEvents((event) => console.log('Event:', event.type));
  const controller = new AbortController(); // Call controller.abort() to cancel; no HTTP server needed.
  const answer = await runtime.ask({
    agentId: agent.id,
    question: 'runtime port',
    signal: controller.signal,
    onToken: (token) => process.stdout.write(token)
  });
  unsubscribe();
  console.log(
    '\nVerified citations:',
    answer.citations.filter((citation) => citation.verified).length
  );
} finally {
  runtime.close();
  await rm(dataDir, { recursive: true, force: true });
}

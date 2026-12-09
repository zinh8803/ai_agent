import { mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { createLocalKnowledgeRuntime, createDomainPackFromDirectory } from '@zinh8803/sdk';

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lka-pack-example-'));
const runtime = createLocalKnowledgeRuntime({ dataDir });
try {
  const archive = await createDomainPackFromDirectory(
    fileURLToPath(new URL('../domain-packs/example/', import.meta.url))
  );
  const installed = await runtime.domainPacks.import(archive);
  console.log(
    await runtime.ask({ agentId: installed.agentId!, question: 'Local Runtime Guide server port' })
  );
  console.log('Original archive bytes:', runtime.domainPacks.export(installed.id).byteLength);
  await runtime.domainPacks.uninstall(installed.id);
} finally {
  runtime.close();
  await rm(dataDir, { recursive: true, force: true });
}

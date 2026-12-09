import { Command } from 'commander';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { createDomainPackFromDirectory, validateDomainPack, PACK_LIMITS, RUNTIME_VERSION } from '@zinh8803/sdk';
import {
  ExecutionCancelledError,
  type LanguageCode,
  LkaError,
  type LocalKnowledgeRuntime,
  type LocalKnowledgeRuntimeConfig,
  type OperatingMode,
  type SearchMode,
  ValidationError,
  createLocalKnowledgeRuntime
} from '@zinh8803/sdk';

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

export interface CreateCliOptions {
  runtimeFactory?: (config?: LocalKnowledgeRuntimeConfig) => LocalKnowledgeRuntime;
  io?: CliIo;
}

const defaultIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text)
};

function writeLine(out: (text: string) => void, line = ''): void {
  out(`${line}\n`);
}

export function createCliProgram(options: CreateCliOptions = {}): Command {
  const io = options.io ?? defaultIo;
  const makeRuntime = options.runtimeFactory ?? createLocalKnowledgeRuntime;

  const program = new Command();
  program
    .name('lka')
    .description('LocalKnowledge Agent — Local Knowledge AI Agent Runtime CLI')
    .version(RUNTIME_VERSION)
    .option('--data-dir <path>', 'Custom data directory path')
    .option('--ollama-url <url>', 'Custom Ollama base URL');

  const withRuntime = async <T>(
    fn: (runtime: LocalKnowledgeRuntime) => Promise<T>
  ): Promise<T> => {
    const globalOpts = program.opts<{ dataDir?: string; ollamaUrl?: string }>();
    const runtime = makeRuntime({
      dataDir: globalOpts.dataDir,
      ollamaBaseUrl: globalOpts.ollamaUrl
    });
    try {
      return await fn(runtime);
    } finally {
      runtime.close();
    }
  };

  // 1. status
  program
    .command('status')
    .description('Check local Runtime, SQLite/Vector stats, and Ollama connection status')
    .action(async () => {
      await withRuntime(async (runtime) => {
        const status = await runtime.checkModelStatus();
        const kbs = runtime.listKnowledgeBases();
        const agents = runtime.listAgents();
        const docCount = runtime.repositories.documents.countAll();
        const nativeVec = runtime.repositories.vectors.isNativeVecLoaded();

        writeLine(io.stdout, '=== LocalKnowledge Agent Status ===');
        writeLine(io.stdout, `Data Directory   : ${runtime.dataDir}`);
        writeLine(io.stdout, `Vector Engine    : ${nativeVec ? 'sqlite-vec (native SIMD)' : 'JS cosine fallback'}`);
        writeLine(io.stdout, `Knowledge Bases  : ${kbs.length}`);
        writeLine(io.stdout, `Documents        : ${docCount}`);
        writeLine(io.stdout, `Agents           : ${agents.length}`);
        writeLine(
          io.stdout,
          `Ollama (${status.baseUrl}): ${status.available ? `ONLINE (v${status.version})` : 'OFFLINE'}`
        );

        if (status.available) {
          if (status.models.length > 0) {
            writeLine(io.stdout, 'Installed Models :');
            for (const m of status.models) {
              const sizeMb = (m.sizeBytes / (1024 * 1024)).toFixed(1);
              writeLine(io.stdout, `  - ${m.name} (${sizeMb} MB)`);
            }
          }
        } else if (status.errorMessage) {
          writeLine(io.stdout, `Reason           : ${status.errorMessage}`);
        }

        if (status.guidance) {
          writeLine(io.stdout, `Guidance         : ${status.guidance}`);
        }
      });
    });

  // 2. kb
  const kbCmd = program.command('kb').description('Manage Knowledge Bases');

  kbCmd
    .command('create <name>')
    .description('Create a new isolated Knowledge Base')
    .option('-d, --description <text>', 'Description', '')
    .option('--domain <domain>', 'Domain label', 'general')
    .option('--lang <lang>', 'Language (vi | en | auto)', 'auto')
    .option('--embedding-model <model>', 'Enable vector indexing with Ollama embedding model (e.g. bge-m3)')
    .action(
      async (
        name: string,
        cmdOpts: {
          description: string;
          domain: string;
          lang: LanguageCode;
          embeddingModel?: string;
        }
      ) => {
        await withRuntime(async (runtime) => {
          const kb = runtime.createKnowledgeBase({
            name,
            description: cmdOpts.description,
            domain: cmdOpts.domain,
            language: cmdOpts.lang,
            embeddingModel: cmdOpts.embeddingModel ?? null
          });
          writeLine(
            io.stdout,
            `Created Knowledge Base "${kb.name}" (ID: ${kb.id}, embedding=${kb.embeddingModel ?? 'disabled'})`
          );
        });
      }
    );

  kbCmd
    .command('list')
    .description('List all Knowledge Bases')
    .action(async () => {
      await withRuntime(async (runtime) => {
        const kbs = runtime.listKnowledgeBases();
        if (kbs.length === 0) {
          writeLine(io.stdout, 'No Knowledge Bases found. Create one with `lka kb create <name>`.');
          return;
        }
        for (const kb of kbs) {
          const docs = runtime.listDocuments(kb.id);
          const vecCount = runtime.repositories.vectors.countByKnowledgeBase(kb.id);
          writeLine(
            io.stdout,
            `- ${kb.name} [id=${kb.id}] (domain=${kb.domain}, lang=${kb.language}, docs=${docs.length}, vectors=${vecCount}, embedModel=${kb.embeddingModel ?? 'none'})`
          );
        }
      });
    });

  kbCmd
    .command('rebuild-vectors <idOrName>')
    .description('Rebuild vector embeddings for all Ready documents in a Knowledge Base')
    .option('--embedding-model <model>', 'Switch to a new embedding model (e.g. bge-m3)')
    .action(async (idOrName: string, cmdOpts: { embeddingModel?: string }) => {
      await withRuntime(async (runtime) => {
        const job = runtime.enqueueRebuildVectors(idOrName, cmdOpts.embeddingModel);
        await runtime.drainIndexingQueue();
        const completed = runtime.repositories.indexingJobs.findById(job.id);
        if (completed?.status === 'Failed') {
          throw new ValidationError(
            `Vector rebuild failed: ${completed.errorMessage ?? 'unknown error'}`
          );
        }
        const kb = runtime.resolveKnowledgeBase(idOrName);
        const vecCount = runtime.repositories.vectors.countByKnowledgeBase(kb.id);
        writeLine(
          io.stdout,
          `Rebuilt vector index for "${kb.name}" with model "${kb.embeddingModel}" -> ${vecCount} vectors (${kb.embeddingDimensions ?? 0}d).`
        );
      });
    });

  kbCmd
    .command('jobs <idOrName>')
    .description('List recent indexing jobs for a Knowledge Base')
    .action(async (idOrName: string) => {
      await withRuntime(async (runtime) => {
        const jobs = runtime.listIndexingJobs(idOrName, 20);
        if (jobs.length === 0) {
          writeLine(io.stdout, `No indexing jobs recorded for "${idOrName}".`);
          return;
        }
        for (const job of jobs) {
          const errSuffix = job.errorMessage ? ` | error="${job.errorMessage}"` : '';
          writeLine(
            io.stdout,
            `- [${job.status}] ${job.jobType} [id=${job.id}] progress=${job.progress}% attempts=${job.attempts}${errSuffix}`
          );
        }
      });
    });

  kbCmd
    .command('delete <idOrName>')
    .description('Delete a Knowledge Base and all its documents/indexes')
    .action(async (idOrName: string) => {
      await withRuntime(async (runtime) => {
        await runtime.deleteKnowledgeBase(idOrName);
        writeLine(io.stdout, `Deleted Knowledge Base "${idOrName}".`);
      });
    });

  // 3. doc
  const docCmd = program.command('doc').description('Manage Documents inside a Knowledge Base');

  docCmd
    .command('import <kbIdOrName> <files...>')
    .description('Import .txt, .md, .pdf, .docx, .json, .csv, or .html documents into a Knowledge Base')
    .option('--lang <lang>', 'Language override (vi | en | auto)')
    .option('--incremental', 'Skip unchanged files or replace modified files with the same filename', false)
    .action(
      async (
        kbIdOrName: string,
        files: string[],
        cmdOpts: { lang?: LanguageCode; incremental: boolean }
      ) => {
        await withRuntime(async (runtime) => {
          for (const filePath of files) {
            const res = await runtime.importDocumentFile({
              knowledgeBaseIdOrName: kbIdOrName,
              filePath,
              language: cmdOpts.lang,
              incremental: cmdOpts.incremental
            });
            if (res.skippedUnchanged) {
              writeLine(
                io.stdout,
                `Skipped unchanged "${res.document.name}" [id=${res.document.id}]`
              );
            } else {
              writeLine(
                io.stdout,
                `Imported "${res.document.name}" [id=${res.document.id}] -> ${res.chunks.length} chunks, ${res.embeddedChunksCount} vectors (${res.document.status})`
              );
            }
          }
        });
      }
    );

  docCmd
    .command('list <kbIdOrName>')
    .description('List documents in a Knowledge Base')
    .action(async (kbIdOrName: string) => {
      await withRuntime(async (runtime) => {
        const docs = runtime.listDocuments(kbIdOrName);
        if (docs.length === 0) {
          writeLine(io.stdout, `No documents in Knowledge Base "${kbIdOrName}".`);
          return;
        }
        for (const doc of docs) {
          writeLine(
            io.stdout,
            `- ${doc.name} [id=${doc.id}] (format=${doc.format}, chunks=${doc.chunkCount}, status=${doc.status})`
          );
        }
      });
    });

  docCmd
    .command('reindex <documentId>')
    .description('Re-parse, re-chunk, and re-index an existing document')
    .action(async (documentId: string) => {
      await withRuntime(async (runtime) => {
        const res = await runtime.reindexDocument(documentId);
        writeLine(
          io.stdout,
          `Reindexed "${res.document.name}" [id=${res.document.id}] -> ${res.chunks.length} chunks (${res.document.status})`
        );
      });
    });

  docCmd
    .command('delete <documentId>')
    .description('Delete a document and purge its chunks, vectors, and FTS index')
    .action(async (documentId: string) => {
      await withRuntime(async (runtime) => {
        const ok = await runtime.deleteDocument(documentId);
        if (!ok) {
          throw new ValidationError(`Document not found: ${documentId}`);
        }
        writeLine(io.stdout, `Deleted document ${documentId} and all associated chunks/indexes.`);
      });
    });

  // 4. agent
  const agentCmd = program.command('agent').description('Manage Knowledge Agents');

  agentCmd
    .command('create <name>')
    .description('Create an Agent bound to a Knowledge Base')
    .requiredOption('--kb <kbIdOrName>', 'Target Knowledge Base ID or name')
    .option('-m, --model <model>', 'Ollama chat model', process.env.LKA_DEFAULT_CHAT_MODEL ?? 'qwen3:4b')
    .option('--mode <mode>', 'Operating mode (lite | standard | agent)', 'standard')
    .option('--instructions <text>', 'Custom system instructions')
    .option('--lang <lang>', 'Response language (vi | en | auto)', 'auto')
    .option('--no-strict', 'Disable strict domain mode')
    .action(
      async (
        name: string,
        cmdOpts: {
          kb: string;
          model: string;
          mode: OperatingMode;
          instructions?: string;
          lang: LanguageCode;
          strict: boolean;
        }
      ) => {
        await withRuntime(async (runtime) => {
          const agent = runtime.createAgent({
            name,
            knowledgeBaseId: cmdOpts.kb,
            model: cmdOpts.model,
            mode: cmdOpts.mode,
            systemInstructions: cmdOpts.instructions,
            language: cmdOpts.lang,
            strictDomainMode: cmdOpts.strict
          });
          writeLine(
            io.stdout,
            `Created Agent "${agent.name}" [id=${agent.id}] (mode=${agent.mode}, model=${agent.model})`
          );
        });
      }
    );

  agentCmd
    .command('list')
    .description('List configured Agents')
    .action(async () => {
      await withRuntime(async (runtime) => {
        const agents = runtime.listAgents();
        if (agents.length === 0) {
          writeLine(
            io.stdout,
            'No Agents found. Create one with `lka agent create <name> --kb <kbName>`.'
          );
          return;
        }
        for (const a of agents) {
          writeLine(
            io.stdout,
            `- ${a.name} [id=${a.id}] (kb=${a.knowledgeBaseId}, mode=${a.mode}, model=${a.model})`
          );
        }
      });
    });

  agentCmd
    .command('delete <idOrName>')
    .description('Delete an Agent')
    .action(async (idOrName: string) => {
      await withRuntime(async (runtime) => {
        runtime.deleteAgent(idOrName);
        writeLine(io.stdout, `Deleted Agent "${idOrName}".`);
      });
    });

  // 5. ask
  program
    .command('ask <question>')
    .description('Ask a question to an Agent (or directly against a Knowledge Base)')
    .option('-a, --agent <idOrName>', 'Agent ID or name')
    .option('--kb <idOrName>', 'Knowledge Base ID or name (auto-uses/creates default agent)')
    .option('--lite', 'Run in Lite Mode (extractive FTS5, no Ollama required)', false)
    .option('--search-mode <mode>', 'Retrieval mode (keyword | semantic | hybrid)')
    .option('-c, --conversation <id>', 'Continue an existing conversation ID')
    .option('-k, --top-k <number>', 'Number of chunks to retrieve', '5')
    .action(
      async (
        question: string,
        cmdOpts: {
          agent?: string;
          kb?: string;
          lite: boolean;
          searchMode?: SearchMode;
          conversation?: string;
          topK: string;
        }
      ) => {
        const topK = Number(cmdOpts.topK);
        if (!/^\d+$/u.test(cmdOpts.topK) || !Number.isSafeInteger(topK) || topK < 1 || topK > 20) {
          throw new ValidationError('--top-k must be an integer between 1 and 20.');
        }
        await withRuntime(async (runtime) => {
          let targetAgentId: string;

          if (cmdOpts.agent) {
            targetAgentId = runtime.resolveAgent(cmdOpts.agent).id;
          } else if (cmdOpts.kb) {
            const kb = runtime.resolveKnowledgeBase(cmdOpts.kb);
            const existing = runtime
              .listAgents()
              .find((a) => a.knowledgeBaseId === kb.id);
            if (existing) {
              targetAgentId = existing.id;
            } else {
              const autoAgent = runtime.createAgent({
                name: `${kb.name} Assistant`,
                knowledgeBaseId: kb.id,
                mode: cmdOpts.lite ? 'lite' : 'standard'
              });
              targetAgentId = autoAgent.id;
            }
          } else {
            const agents = runtime.listAgents();
            if (agents.length === 1) {
              targetAgentId = agents[0]!.id;
            } else {
              throw new ValidationError(
                'Please specify `--agent <name>` or `--kb <kbName>` (multiple or zero agents exist).'
              );
            }
          }

          const abortController = new AbortController();
          const onSigInt = (): void => {
            abortController.abort();
          };
          process.once('SIGINT', onSigInt);

          let streamedText = '';
          try {
            const result = await runtime.ask({
              agentId: targetAgentId,
              question,
              conversationId: cmdOpts.conversation,
              modeOverride: cmdOpts.lite ? 'lite' : undefined,
              searchMode: cmdOpts.searchMode,
              topK,
              signal: abortController.signal,
              onToken: (token) => {
                if (!streamedText) writeLine(io.stdout, '[Draft / Bản nháp — chưa kiểm chứng]');
                streamedText += token;
                io.stdout(token);
              }
            });

            if (!streamedText) {
              io.stdout(result.answer);
            } else if (streamedText.trim() !== result.answer.trim()) {
              writeLine(io.stdout, '\n\n--- Final result / Kết quả cuối ---');
              io.stdout(result.answer);
            }
            writeLine(io.stdout, '');

            if (result.citations.length > 0) {
              writeLine(io.stdout, '\n--- Citations ---');
              for (const cit of result.citations) {
                const headingPart = cit.heading ? ` > ${cit.heading}` : '';
                const pagePart = cit.pageNumber !== null ? ` (page ${cit.pageNumber})` : '';
                writeLine(
                  io.stdout,
                  `[${cit.citationIndex}] ${cit.documentName}${pagePart}${headingPart} (chunk=${cit.chunkId})`
                );
                writeLine(io.stdout, `    "${cit.excerpt}"`);
              }
            }

            writeLine(
              io.stdout,
              `\n[run=${result.runId} | conversation=${result.conversationId} | mode=${result.mode} | ${result.durationMs}ms]`
            );
          } finally {
            process.removeListener('SIGINT', onSigInt);
          }
        });
      }
    );

  const pack = program.command('pack').description('Validate, install and share local Domain Packs');
  const readPack = async (file: string) => {
    if ((await stat(file)).size > PACK_LIMITS.archiveBytes) throw new ValidationError('Pack exceeds 50 MiB');
    return readFile(file);
  };
  pack.command('create <directory> <archive>').description('Package a local directory (never executes its contents)')
    .action(async (directory: string, archive: string) => {
      await writeFile(archive, await createDomainPackFromDirectory(directory), { flag: 'wx' });
      writeLine(io.stdout, `Created ${archive}`);
    });
  pack.command('validate <archive>').action(async (archive: string) => {
    const value = await validateDomainPack(await readPack(archive));
    writeLine(io.stdout, JSON.stringify({ manifest: value.manifest, documents: value.documents.length }, null, 2));
  });
  pack.command('import <archive>').option('--model <model>', 'Chat model (never downloaded automatically)')
    .option('--embedding-model <model>', 'Opt in to local vector indexing')
    .action(async (archive: string, opts: { model?: string; embeddingModel?: string }) => {
      await withRuntime(async runtime => {
        const value = await runtime.domainPacks.import(await readPack(archive), opts);
        writeLine(io.stdout, JSON.stringify(value, null, 2));
      });
    });
  pack.command('list').action(() => withRuntime(async runtime => { writeLine(io.stdout, JSON.stringify(runtime.domainPacks.list(), null, 2)); }));
  pack.command('export <id> <archive>').description('Export original distribution, excluding personal data')
    .action((id: string, archive: string) => withRuntime(async runtime => {
      await writeFile(archive, runtime.domainPacks.export(id), { flag: 'wx' });
      writeLine(io.stdout, `Exported ${archive}`);
    }));
  pack.command('remove <id>').description('Delete pack and its owned KB/agents/history')
    .option('--yes', 'Confirm deleting the pack Knowledge Base and associated data')
    .action((id: string, opts: { yes?: boolean }) => withRuntime(async runtime => {
      if (!opts.yes) throw new ValidationError('Use --yes to confirm deleting the pack and its Knowledge Base');
      await runtime.domainPacks.uninstall(id); writeLine(io.stdout, 'Removed');
    }));
  pack.command('rebuild <id>').action((id: string) => withRuntime(async runtime => {
    await runtime.domainPacks.rebuild(id); writeLine(io.stdout, 'Rebuilt');
  }));
  return program;
}

export async function runCli(
  argv: string[],
  options: CreateCliOptions = {}
): Promise<number> {
  const io = options.io ?? defaultIo;
  const program = createCliProgram(options);
  program.exitOverride();

  try {
    await program.parseAsync(argv);
    return 0;
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err.code === 'commander.helpDisplayed' || err.code === 'commander.version')
    ) {
      return 0;
    }

    if (err instanceof ExecutionCancelledError) {
      writeLine(io.stderr, `\n[Cancelled] ${err.message}`);
      return 130;
    }

    if (err instanceof LkaError) {
      writeLine(io.stderr, `Error [${err.code}]: ${err.message}`);
      if (err.userGuidance) {
        writeLine(io.stderr, `Hint: ${err.userGuidance}`);
      }
      return 1;
    }

    const message = err instanceof Error ? err.message : String(err);
    writeLine(io.stderr, `Error: ${message}`);
    return 1;
  }
}

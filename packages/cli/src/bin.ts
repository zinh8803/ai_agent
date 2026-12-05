#!/usr/bin/env node
import { runCli } from './cli-app.js';

const exitCode = await runCli(process.argv);
process.exitCode = exitCode;

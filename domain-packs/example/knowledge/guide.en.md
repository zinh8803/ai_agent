# Local Runtime Guide

## Server

The Local Runtime Guide server listens on port 4317 by default. The default address is 127.0.0.1.

## Lite Mode

Lite Mode uses SQLite FTS5 search and returns matching document extracts with verified citations. Lite Mode does not require Ollama or an API key.

## Backup

A database snapshot contains indexed text, embeddings, settings and conversations. A database snapshot does not include source files. Stop the runtime and copy the entire data directory to back up source files as well.

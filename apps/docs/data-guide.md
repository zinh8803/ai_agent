# Domain data

Choose a knowledge base for each subject, upload readable TXT, Markdown, DOCX or text-layer PDF, and wait for Ready before asking questions. Keep document titles, authors, dates and role labels intact; test known questions and inspect citations after indexing.

Use official documentation, licensed textbooks, public datasets or your authorized internal documents. Check licensing, version and update dates before importing. The runtime does not scrape websites automatically or provide OCR for scanned PDFs. Export a Domain Pack to share a curated collection with instructions and glossary.

Start with [Quickstart](./quickstart), inspect [Domain Packs](./domain-packs), or use [Troubleshooting](./troubleshooting) when extracted text or citations are incomplete.

## Inspect sources and document quality

In chat, click an answer citation to see the highlighted source passage, surrounding text and page/heading when available. **Go to highlighted passage** returns to the selection. This shows extracted text, not the original PDF layout, and does not prove every AI claim. Ask again for a fresh citation after reindexing or deleting a source.

Open **Knowledge → choose a knowledge base → Preview & check** on a document. The report shows character and passage counts and warns about empty/short text, replacement/control characters, repeated passages, matching documents within the same knowledge base and invalid passage positions. Use **Check again** to refresh. OCR scanned files externally or export encoding-damaged files again before importing and reindexing.

These checks run locally without a model or API fees. Warnings need human review; they never edit/delete files and cannot guarantee detection of every missing page or factual error.

## Multiple-file import progress

Each file reports estimated stage progress: parsing, chunking, embedding and indexing, plus completed/total passages during embedding. This is not a time-remaining percentage. Uploading is shown separately before server processing. Failed files are listed individually while remaining files continue; success requires the server completion result.

For mixed-topic collections, name the intended document or topic and inspect citations. Low can skip query embedding for a strong phrase match, retaining semantic fallback otherwise. Local reranking demotes contents/reference pages and duplicate passages. Medium is useful for broader summaries. Model loading and generation still affect latency; the entire collection is not sent to the model.

## Expanded explanations

In Chat, choose **Answer style → Expanded explanation** beside Low/Medium/High. Standard and Agent can explain document concepts and invent clearly labelled examples; Lite remains extractive. Try “Explain encapsulation and give an example in C# using BankAccount.” Medium allows more room for code and a walkthrough.

This request-level choice also applies to regeneration without changing the saved agent. The documentary foundation still needs valid citations. The app separates original excerpts from the generated explanation; missing evidence prevents illustration generation. Examples use the local model's existing knowledge, without browsing or training; code is not automatically executed or tested. Expanded answers appear after source checks.

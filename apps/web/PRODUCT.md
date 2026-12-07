# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

LocalKnowledge Agent is an existing local-first document question-answering workspace. The user requested an additional ability to generate AI images from text using a model running locally, on a new branch based on main (2026-12-07).

## Operating Context

The user has no image-generation engine installed yet. Hardware inspection found Intel UHD Graphics 620; no generation latency has been measured. Engine/model installation and large downloads have not been authorized.

## Capabilities and Constraints

Existing stack and shell: React, TypeScript, local Hono API, Vietnamese/English interface, light/dark themes. No API key or cloud service. Preserve document/chat behavior and the existing visual system. Image generation is separate from knowledge retrieval and receives only the explicit image prompt. Do not fabricate generated examples or performance results.

## Evidence on Hand

Repository specification: ../../feature.md. Existing visual implementation: src/main.tsx, src/style.css, src/button.tsx. User confirmed text-to-image local generation; detailed art styles and further image editing tools remain open, outside this first feature.

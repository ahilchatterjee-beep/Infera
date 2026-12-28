import { writeFile } from 'node:fs/promises';
import { build } from 'vite';

const origin = process.env.VITE_PUBLIC_API_ORIGIN;
if (!origin || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
  throw new Error('Set VITE_PUBLIC_API_ORIGIN to the HTTPS API origin without credentials, path or trailing slash.');
}
await build({ base: './', build: { outDir: 'dist-public' } });
// The same directory works as a prebuilt Vercel site and a Static Space.
await writeFile('dist-public/README.md', `---
title: Infera
emoji: 💬
colorFrom: blue
colorTo: indigo
sdk: static
app_file: index.html
---

Infera is a personal demo of Qwen2-0.5B-Instruct on a custom inference engine.
The shared API processes prompts and recent turns. Avoid sensitive information.
Chat history is stored in your browser. Offline examples are labeled replay.
`);

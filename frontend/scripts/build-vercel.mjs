import { build } from 'vite';

// Only browser assets enter this directory. Keep Vercel linkage outside it.
process.env.VITE_PUBLIC_API_ORIGIN = 'https://ahilgotlost-infera.hf.space';
await build({ build: { outDir: 'dist-vercel' } });

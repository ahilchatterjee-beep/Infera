// One request per invocation. No query text in the command line or shell.
import { readFileSync } from 'node:fs';
import retrieve from '../api/retrieve.js';

const body = JSON.parse(readFileSync(0, 'utf8'));
await retrieve({ method: 'POST', headers: { 'content-type': 'application/json' }, body }, {
  setHeader() {}, // FastAPI sets no-store on the HTTP response.
  status(status) {
    return { json: body => process.stdout.write(JSON.stringify({ status, body })) };
  },
});

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from './env.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';

const env = parseEnv(process.env);
await connectDb(env.MONGODB_URI);

const here = path.dirname(fileURLToPath(import.meta.url));
const app = createApp({ clientDist: path.resolve(here, '../../client/dist') });
app.listen(env.PORT, () => console.log(`server listening on :${env.PORT}`));

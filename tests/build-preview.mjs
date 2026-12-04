import { spawn } from 'node:child_process';
import { fixtureEnv } from './fixtures/studio-supabase.mjs';
const build = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'build'], { env: { ...process.env, ...fixtureEnv }, stdio: 'inherit' });
build.on('exit', code => { process.exitCode = code ?? 1; });

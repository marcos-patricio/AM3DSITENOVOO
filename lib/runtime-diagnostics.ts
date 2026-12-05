import 'server-only';

/** Startup log only. Never expose an endpoint, environment, headers or session. */
export function logRuntimeVersions() {
  console.info('[AM3DBR runtime]', JSON.stringify({
    node: process.version,
    undici: process.versions.undici || null,
  }));
}

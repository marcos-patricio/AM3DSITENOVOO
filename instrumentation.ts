export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logRuntimeVersions } = await import('./lib/runtime-diagnostics');
    logRuntimeVersions();
  }
}

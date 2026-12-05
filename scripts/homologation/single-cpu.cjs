// Build-only resource discovery, matching the one-vCPU VPS. Production files
// and runtime are not patched. Docker still enforces the actual CPU/memory cap.
const os = require('node:os');
const first = os.cpus()[0];
os.cpus = () => first ? [first] : [];
os.availableParallelism = () => 1;
require('node:module').syncBuiltinESMExports();

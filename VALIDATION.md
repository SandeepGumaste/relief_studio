# Validation

Verified on 1 December 2026 with the included dependency lockfile:

- Dependency installation completed.
- `npm run build` passed TypeScript compilation and the Vite production build.
- `npm run verify` passed geometry, carrier connectivity/interference, and both archive checks.
- `npm run verify:lean` passed the lean range, 65-degree geometry, mounting socket, volume, and export checks.
- Production assets use relative paths, including the bundled export worker and Manifold WASM.

The production build emits a bundle-size advisory and a Node-module externalization notice from Manifold. These did not fail the build. Browser/GPU behavior was not re-tested during this source packaging pass. Physical fit and printing still require a test print.

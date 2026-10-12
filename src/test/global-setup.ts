// Boots the real Next.js dev server (if one isn't already listening on
// BASE_URL) so the integration tests exercise actual HTTP requests against
// actual API routes and the actual Postgres database — nothing here is
// mocked. If a server is already running (e.g. you started `npm run dev`
// yourself), we reuse it and leave it running after the tests finish.
import { spawn, ChildProcess } from "node:child_process";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

let spawnedProcess: ChildProcess | null = null;

async function isUp(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/auth/csrf`);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUp(timeoutMs: number): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isUp()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

export async function setup() {
  if (await isUp()) {
    console.log(`[global-setup] Reusing already-running server at ${BASE_URL}`);
    return;
  }

  console.log("[global-setup] No server detected, starting `next dev`...");
  spawnedProcess = spawn("npx", ["next", "dev"], {
    cwd: process.cwd(),
    env: process.env,
    stdio: "pipe",
  });

  const ready = await waitForUp(30000);
  if (!ready) {
    throw new Error("Dev server did not become ready within 30s. Check `npm run dev` output.");
  }
  console.log("[global-setup] Server is ready.");
}

export async function teardown() {
  if (spawnedProcess) {
    spawnedProcess.kill();
    console.log("[global-setup] Stopped the server we started for this test run.");
  }
}

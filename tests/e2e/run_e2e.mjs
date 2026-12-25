// Node.js E2E test runner for `sidra-lang/js.sdr` (supports `--wasm-gc` [default] and `--js`).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJsBridge } from "../../host/js_bridge.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv.includes("--js") ? "js" : "wasm-gc";
const buildDir = path.join(__dirname, "build");
const gluePath = path.join(buildDir, "js_e2e.mjs");

const bridge = createJsBridge();
let mod;
if (mode === "js") {
  bridge.installGlobal();
  mod = await import(`${gluePath}?mode=js`);
  bridge.attach(mod);
} else {
  const wasmPath = path.join(buildDir, "js_e2e.wasm");
  mod = await import(`${gluePath}?mode=wasm-gc`);
  const instance = await mod.instantiate(fs.readFileSync(wasmPath), bridge.imports);
  bridge.attach(instance.exports);
}

mod.run_e2e();

const deadline = Date.now() + 10_000;
while (!mod.e2e_done()) {
  if (Date.now() > deadline) {
    throw new Error(`E2E (${mode}) timeout (liveCount=${bridge.liveCount()})`);
  }
  await new Promise((r) => setTimeout(r, 10));
}

const ok = mod.e2e_ok();
const report = mod.e2e_report();
const hostLive = bridge.liveCount();

if (!ok || hostLive !== 0) {
  console.error(`FAIL [js.sdr ${mode} E2E]: ${report} (hostLive=${hostLive})`);
  process.exit(1);
}

console.log(`PASS [js.sdr ${mode} E2E]: ${report}`);

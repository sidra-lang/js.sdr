# AGENTS.md — `sidra-lang/js.sdr`

Repository conventions and verification workflow for agents working on `js.sdr`.

## Design Invariants

1. **Zero compiler modifications**: `js.sdr` must remain 100% compatible with upstream `sidra` (`--target wasm-gc` and `--target js`) without requiring bespoke compiler patches.
2. **Ultra-thin host bridge (`host/js_bridge.mjs`)**: Keep the JS bridge minimal (~80–150 lines), zero-dependency, CSP-safe (no `eval` / `new Function`), and portable across Browsers (Safari / iOS WKWebView), Node.js 22/24, and Cloudflare Workers.
3. **Verify-First PDD (zero orphan kernels)**:
   - Handle sentinel/drop legality (`isSentinelHandle`, `canDropHandle`), async continuation transitions (`cbNextState`, `cbAction`, `cbPendingDelta`, `nextCallbackId`), and Base64 bounds (`b64DecodeChar`, `b64EncodeByte`, `b64DecodedBound`) live in `src/kernel.sdr` as `verified def`.
   - Production modules (`src/handle.sdr`, `src/async.sdr`) must call these verified kernels directly rather than duplicating boolean/state logic.
   - `verify/js_async_protocol.sdr` imports `js.kernel` directly and proves unbounded (`--protocol --induction`) single-shot resume and non-leaking settlement invariants.
4. **Deterministic zero-leak handle discipline**:
   - Every dynamic `JsHandle` allocated inside library helpers must be released via `defer drop(...)` or `withHandle(...)` on every exit path (normal return, `?`, or L3 discontinuation).
   - Sentinel handles `0` (`null`/`undefined`) and `1` (`globalThis`) are never freed (`canDropHandle` guard in Sidra + `id >= 2` guard in JS).
   - End-to-end tests must assert `jsLiveCount() == 0`, `pendingAsyncCount() == 0`, and `bridge.liveCount() === 0`.

## Standard Verification Commands

Run all commands below before committing or pushing:

```sh
sidra check
sidra doc js >/dev/null && sidra doc js.async >/dev/null && sidra doc js.crypto >/dev/null && sidra doc js.web >/dev/null
sidra verify
sidra verify --protocol --induction verify/js_async_protocol.sdr
sidra test
(cd tests/e2e && sidra build --target wasm-gc) && node tests/e2e/run_e2e.mjs --wasm-gc
(cd tests/e2e && sidra build --target js) && node tests/e2e/run_e2e.mjs --js
```

## 纯 Sidra 工程铁律

- **纯 Sidra 铁律**：本仓库业务逻辑一律用纯 Sidra（`.sdr`）编写，只允许最小平台宿主胶水（如系统/Web/Metal/Audio API 桥接）；严禁绕道用 TS/JS/Swift/Python 等写业务逻辑。若 Sidra 语言或标准库对目标平台支持不足，优先补齐 Sidra 自身能力而非在下游绕道。
- **Verify 规范**：可判定不变量优先用 `sidra verify`（`verified def`）覆盖并接入热路径单一事实来源；严禁手写脱离生产迁移函数的独立纸面 `*_protocol.sdr` 模型。

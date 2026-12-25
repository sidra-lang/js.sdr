# js.sdr

Official universal JavaScript / Web host interop library for [Sidra](https://github.com/sidra-lang/sidra.sdr).

Built with **zero compiler modifications** on Sidra's existing primitives:
- `pub opaque data JsHandle(Int)` + `defer`-backed `withHandle` deterministic lifetime management;
- Universal ultra-thin ESM host bridge [`host/js_bridge.mjs`](host/js_bridge.mjs) (~142 lines, zero dependencies);
- Layer-3 algebraic effect `effect JsAsync` for direct-style `Promise` awaiting, timers, cancellation, and event callbacks;
- Formally verified handle & continuation lifecycle kernel (`src/kernel.sdr` + `verify/js_async_protocol.sdr`);
- Compatible with **Browsers** (including Safari / iOS WKWebView), **Node.js 22/24**, and **Cloudflare Workers**, across both `--target wasm-gc` and `--target js`.

## Architecture & Modules

| Module / File | Purpose |
| --- | --- |
| [`host/js_bridge.mjs`](host/js_bridge.mjs) | Zero-dependency ESM bridge (`createJsBridge()`) maintaining the integer handle table (`0 = null/undefined`, `1 = globalThis`, `>= 2` dynamic handles) and `env.*` host imports. |
| [`src/kernel.sdr`](src/kernel.sdr) | Formally verified (`verified def`) pure kernel for sentinel/drop invariants, single-shot continuation state machine (`CbState` / `CbEvent` / `CbAction`), and Base64 binary bridging. |
| [`src/raw.sdr`](src/raw.sdr) | Low-level `extern "js_..."` declarations bound to `host/js_bridge.mjs`. |
| [`src/handle.sdr`](src/handle.sdr) | `JsHandle`, `withHandle`, `drop`, `jsLiveCount`, `JsVal` conversions (`fromStr`/`toStr`, `fromInt`/`toInt`, `fromFloat`/`toFloat`, `fromBool`/`toBool`, `fromBytes`/`toBytes`), objects, arrays, calls, and constructors. |
| [`src/async.sdr`](src/async.sdr) | `Promise`, `effect JsAsync { def awaitRaw(p: JsHandle): Result JsHandle String }`, `await`, `spawnAsync`, `cancelAsync`, `sleepMs`, `promiseAll`, `promiseRace`, and `pub extern "__js_resume"` / `"__js_callback"`. |
| [`src/crypto.sdr`](src/crypto.sdr) | Strongly-typed WebCrypto bindings (`CryptoKey`, `CryptoKeyPair`, `getRandomBytes`, `sha256`, `generateEd25519`/`signEd25519`/`verifyEd25519`, `generateX25519`/`deriveBitsX25519`, `aesGcmEncrypt`/`aesGcmDecrypt`, raw key import/export). |
| [`src/web.sdr`](src/web.sdr) | Strongly-typed Web API wrappers (`TimerId`, `EventTarget`/`EventSubscription`, `AbortController`/`AbortSignal`, `Fetch`, `WebSocket`, `RtcPeerConnection`/`RtcDataChannel`). |
| [`src/js.sdr`](src/js.sdr) | Package root umbrella re-exporting the full public API. |
| [`verify/js_async_protocol.sdr`](verify/js_async_protocol.sdr) | Unbounded (`--protocol --induction`) formal proof that continuations never double-resume, never leak settled entries, and handle accounting never underflows or frees sentinels. |

## Quick Start (`--target wasm-gc`)

1. Add `js` to `sidra.toml`:

```toml
name = "my_web_app"
version = "0.1.0"

[deps]
js = { git = "github.com/sidra-lang/js.sdr", version = "0.1.0" }

[target.wasm-gc]
owns_main = true
exports = ["start"]
```

> `__js_resume` and `__js_callback` are exported automatically via `pub extern` in `js.async`.

2. Write direct-style async Sidra code using `effect JsAsync`:

```sidra
use std.bytes.bytesFromString
use std.result.{Result, Ok, Err}
use js.{
    JsAsync, spawnAsync, sleepMs, jsLiveCount,
    generateEd25519, signEd25519, verifyEd25519, cryptoKeyPairDrop,
}

def demo(): Result Bool String / JsAsync = {
    sleepMs(10)?;
    let pair = generateEd25519(false)?;
    defer cryptoKeyPairDrop(pair);
    let msg = bytesFromString("hello sidra");
    let sig = signEd25519(pair.privateKey, msg)?;
    verifyEd25519(pair.publicKey, sig, msg)
}

pub def start(): Void = {
    let _ = spawnAsync(() -> {
        match demo() {
            Ok(valid) -> printLn(f"verified={valid} live={jsLiveCount()}"),
            Err(err) -> printLn(f"error: {err}"),
        }
    });
    ()
}
```

3. Attach `host/js_bridge.mjs` in Browser, Node, or Cloudflare Workers:

```js
import * as glue from "./build/my_web_app.mjs";
import { createJsBridge } from "./host/js_bridge.mjs";

const bridge = createJsBridge();
const instance = await glue.instantiate(undefined, bridge.imports);
bridge.attach(instance.exports);
glue.start();
```

For `--target js`, call `bridge.installGlobal()` before importing the compiled ESM output, then `bridge.attach(mod)`.

## Verification & Testing

```sh
sidra check
sidra verify
sidra verify --protocol --induction verify/js_async_protocol.sdr
sidra test
(cd tests/e2e && sidra build --target wasm-gc) && node tests/e2e/run_e2e.mjs --wasm-gc
(cd tests/e2e && sidra build --target js) && node tests/e2e/run_e2e.mjs --js
```

## License

MIT — see [`LICENSE`](LICENSE).

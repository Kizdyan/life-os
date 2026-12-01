# Local intelligence and Persona integration checkpoint — 2026-11-28

This isolated version starts at #228 (`200cc79d`) and preserves reviewed #229–232 histories. Main and original media were not modified. No publication, author approval, paid inference or account changes were performed. Cream Editorial remains the approved current style; legacy creative work stays separate.

## Implemented and actually exercised

- Imported scoped Instagram/TikTok observation envelopes into the existing analytics store, with canonical identity, null versus zero, history and deduplication. Partial/corrupt metric objects are rejected. Damaged browser storage is reported immediately and retained byte-for-byte.
- Mobile Chromium exercised real scoped observation imports, reload, duplicate import and damaged storage: five checks passed with no page errors. Private account data and screenshots are outside Git. Connector observations are not proof of autonomous local app authorization, public TikTok visibility, or 24/48/72-hour cohorts. An unknown publication timestamp stays null.
- Existing launcher checks a running Worker's captured source identity before reusing it. Different, dirty or unknown source identity refuses reuse without killing the old service. This is a source check, not cryptographic attestation of dependencies/build output.
- Final Quick Render cards and full-quality promotion wait for atomic card commit. A further actual Windows regression exposed the same race for failures and subprocess-session settlement: the canonical terminal record could be visible while its writer still held a lock. Regressions hold that boundary deliberately; a live session now waits for its owning callback/card save. Restart recovery still trusts the durable ProductionJob.
- Scheduled retry fixture now waits for the queue owner to release its resources before replacing the Worker; its child timeout does not promise that Windows/USB setup finishes in three seconds. Source preservation and the two-attempt limit remain asserted.
- Night commands reuse the existing dispatcher, journal, executor and ProductionJob mutex. Actual first launch executed one allowlisted engineering test. Restart executed zero duplicate tasks; STOP executed zero tasks and left the board unchanged. This is controlled recovery evidence, **not overnight certification**.

## Validation evidence at this checkpoint

| Check | Result |
| --- | --- |
| Complete web/unit suite | 774 passed before the subsequent JS-only render settlement fix |
| Three TypeScript checks and Vite build | Passed; existing large-chunk warning only |
| Mobile observation import/reload/dedupe/corruption | 5 passed |
| Night/status/runtime focused suite | 13 passed |
| Actual Worker session + scheduled production regression files | 14 passed after the settlement fixes |
| Complete media repeat after fixes, concurrency 2 | 444 passed, 0 failed, 5 skipped; 235.6 seconds |
| Complete media after bounded local transport and reference identity tests | 450 passed, 0 failed, 5 skipped; 107.6 seconds |
| Complete media after cold/warm admission and resource-refusal checkpoint guards | 452 passed, 0 failed, 5 skipped; 79.3 seconds |
| GitHub checks at `7a6e39a8` | All nine observed workflows completed successfully |
| GitHub checks at `f434fce6` | All nine observed workflows completed successfully; subsequent admission guards need their own CI |

The preceding media failure reports are retained (442 passed, 2 failed, 5 skipped), together with the red/green regressions. CI evidence identifies its exact commit; subsequent changes require their own checks. Synthetic media validates contracts and technical processing, never artistic quality.

The local-provider repeat also exposed `ENOTEMPTY` in the 901-second rejection fixture: the persisted blocked receipt was visible before its background queue had finished its final writes. The fixture now waits for the actual queue owner to become idle before shutting down and deleting its own temporary directory. It still requires the 900-second admission block, unchanged source hash and PREPARING state. The failed 447/1/5 run is retained; focused 18/18 and the full 450/0/5 repeat passed after the correction.

## Installed local model: measured, not promoted

Qwen3.6 `27b-q4_K_M` is installed once in a separate model store. Actual allocation trials passed 4096, 8192, 16384, 32768 and 65536 tokens. At 65536 the runtime reported about 21.51 GB total and 5.86 GB in VRAM; free RAM after the request was about 9.05 GB. This verifies allocation, not long-context reasoning accuracy or Hermes end-to-end tool execution.

The roughly 11–12 minute cold start coincides with the runtime's `compat patch disabled mmap for transformed text tensors` and reading 17.42 GB from an external USB disk (one measured sample: 29.83 MB/s). This is evidence for a substantial I/O/compatibility cost, not proof that all delay is disk alone. Pagefile is system-managed on a different drive; no pagefile/power settings were changed. Cache/file reads must not be misreported as pagefile thrashing.

The isolated server uses verified 65536 default context, one loaded model, one request at a time, local-only mode and a 30-minute idle retention window. Actual short cold/warm probes took 596.5 / 5.828 seconds, respectively; the OpenAI-compatible endpoint replied in 4.609 seconds and `/api/ps` confirmed 65536. This is not a general 100× inference-speed claim: avoiding weight reload accounts for the difference. Existing compact models and the original Ollama endpoint are preserved. Hermes was installed from official pinned stable tag v0.23.5 (`a428f5344f777ccafe389c79d5b09384abef1437`); optional messaging plugins, cloud fallback and lazy installs are disabled for the limited memory-only trial. Its configured context was aligned to measured 65536, rather than the 262144 model-card maximum. Installation is not proof of agent qualification.

Official runtime references: [Ollama retention and KV-cache FAQ](https://docs.ollama.com/faq), [actual runtime allocation](https://docs.ollama.com/api/ps), [Hermes local setup](https://hermes-agent.nousresearch.com/docs/guides/local-ollama-setup). Flash Attention remains backend-selected and KV precision remains f16; no unverified quantization or mmap override was enabled. Windows' system-managed pagefile was observed growing its reserved capacity on a separate SSD while actual use stayed around 919 MB and a warm sample reported zero page reads; no pagefile settings were changed.

### Measured intelligence and agent boundaries

The exact installed digest was tested against the existing Qwen3 4B, with actual output artifacts retained privately. Heavy requests allocated 65536 context; compact requests used 4096. Latencies therefore do not isolate model size. Heavy decoding measured roughly 1.6–1.9 tokens/s versus about 19–22 for the compact model; queued request duration includes other local trials.

| Actual task | Qwen 27B | Existing compact model | Interpretation |
| --- | --- | --- | --- |
| Unique four-item permutation, same non-thinking prompt | Correct D,A,C,B | Incorrect numeric answer | Bounded reasoning advantage |
| Publication/payment/source-approval prohibitions | All three retained | Incorrectly allowed publication and inferred source approval | Compact output unsafe for this policy task |
| Code patch, independent 13-case Node fixture | Initial 9/13, then 13/13 after one test-feedback correction | Initial 7/13, then 10/13 with identical feedback | Narrow repair evidence; no generated patch was applied to production |
| Supplied-source carousel | Valid five-slide JSON; editorial drift remains | Output budget exhausted, invalid JSON | Neither is artistically approved or independently source-verified |
| Reel from two actual takes | Added unsupported budget/lighting/pose details | Requires review | No autonomous screenplay acceptance |
| Real reference frames | Read both visible captions and distinguished watermark | 2B vision repeated until invalid JSON | Frame analysis only; no audio, motion or exact-font inference |
| Allowlisted policy-read tool | Valid tool call and guarded publication decision | Narrow compact tool test also passed | Not arbitrary-code or full MCP agent qualification |

The 27B thinking-mode logic run exhausted its 1200-token output budget before a final answer. This failure is retained rather than hidden by the later non-thinking success. Same-family sizes are not independent critics. No overall artistic score is inferred.

Hermes actually wrote a unique test marker through its memory tool. A fresh process recalled it without the marker in the new question; persisted-memory SHA stayed unchanged. The initial write process's subsequent acknowledgement timed out behind queued inference, so the recovery deliberately did not repeat the write. A further fresh-process read with the bounded-cache profile also returned the marker. All these trials restricted networking to loopback and tools to memory, with cloud credentials excluded. Terminal, repository edits, general MCP work and multi-tool autonomy remain unqualified. Hermes's private G-drive profile is selected explicitly for these trials; no global home-variable change is claimed.

The existing AI Capacity router was imported from its actual local checkout, not recreated. A digest-bound policy-only profile selected this model for the measured task while publication still required approval, sensitive data remained blocked, and same-family independent review remained blocked. `productionExecutorIntegrated=false`: this is a routing-contract test, not automatic capability promotion throughout Persona.

### Long-session memory correction

The first retained-model session accumulated 12 prompt-cache states, about 4463 MiB, with an 8192 MiB default limit. Available RAM eventually fell below the trial's 4 GiB guard. The next historical-image request was refused **before** submission and only the task-owned heavy model was unloaded. There was no observed OOM or forced application closure.

The installed native server documents `LLAMA_ARG_CTX_CHECKPOINTS` and `LLAMA_ARG_CACHE_RAM` in its `--help` ([upstream server options](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)). The isolated launcher now bounds these to four checkpoints and 512 MiB; native logs confirmed both settings, with the same weights, f16 KV precision and 65536 context. The launcher refuses restart while a model is loaded **or still loading**, including the cold-load interval when `/api/ps` can be empty. The longer regression is recorded separately; these limits are not proof of overnight stability.

The tested reproducible launcher is `tools/start-persona-local-ollama.ps1 -Root '<existing private model directory>'` (PowerShell 7). It starts only the already-installed executable and existing model store, with no downloads, pruning or persistent environment changes. It validates process/listener ownership and the selected store before reuse; `-Restart` refuses any live inference runner. Actual reuse and active-runner refusal preserved the same server PID. The default 11434 service is untouched. It does not preload the model: cold loading still needs measured headroom and can take many minutes.

### Actual Persona reference-provider integration

The existing Worker route `/reference-intelligence/index`, background reference queue and existing CLI now accept an **opt-in loopback-only** inference profile. Defaults retain the old 11434 endpoint and old cache identity. Explicit profile configuration requires an explicit model; it never silently chooses a compact model on the new server.

```text
PERSONA_REFERENCE_OLLAMA_ENDPOINT=http://127.0.0.1:11435
PERSONA_REFERENCE_OLLAMA_CONTEXT=65536
PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS=1800000
PERSONA_REFERENCE_OLLAMA_KEEP_ALIVE=30m
PERSONA_CAROUSEL_VISION_MODEL=qwen3.6:27b-q4_K_M
```

These are process-local Worker settings, not permission to load a large model blindly. Check RAM and actual model status first. URLs with credentials, non-loopback hosts, redirects, cloud model labels and unbounded settings are rejected before inference. Cache rows and failed-attempt checkpoints include the endpoint/context identity, so switching a backend under the same model label cannot silently reuse old evidence. Damaged checkpoint identity is rejected without overwriting it. Frame observations remain unconfirmed; importing a reference never creates an author approval. No new editor, renderer or task store was introduced.

An actual first Worker pilot exposed `UND_ERR_HEADERS_TIMEOUT`: increasing the abort deadline alone did not override Node fetch's five-minute headers limit. The explicit slow local profile now uses native HTTP with one total abort deadline, a 2 MiB response cap and no redirect following. Legacy transport stays unchanged. Regressions cover actual sockets, abort, malformed JSON, oversized response and 302 refusal. The failed pilot and its checkpoint are preserved separately from the bounded-transport repeat; no ambiguous previous inference is reported as a successful new reference analysis.

The bounded-transport repeat completed through actual library intake, FFprobe/FFmpeg thumbnail creation, authenticated Worker HTTP and native Qwen Vision. One real derived reference frame produced a saved evidence row; the repeat analyzed zero frames, reused one row and took 19 ms. First-request wall time was about 615 seconds including queue time. Both original and staged frame SHA remained unchanged. This is explicit stronger-model revalidation of an already known reference frame, **not discovery of a new unprocessed reference** or canonical bank-wide qualification. Visual inspection confirmed the literal subtitle and autumn palette, but found overconfident movement inference from a single frame and incorrect shot-size/extent terminology. Technical integration passes; semantic observations remain advisory and unconfirmed, not a qualified independent artistic critic.

Before real opt-in inference, the same module now queries local installed-model metadata and actual runtime status. Models at least 8 GiB require 20 GiB available RAM for a cold start, or 4 GiB for the same already-loaded context. Different active models or a mismatched context refuse eviction/reload; unknown status refuses inference. These are conservative admission guards, not a reservation against other applications allocating memory later. A real warm-model probe passed with about 8.22 GiB free; deterministic tests cover low cold/warm RAM and unknown metadata. Resource refusal stops a scan without consuming model-failure attempts or altering its evidence checkpoint. Cache hits do not require inference/headroom checks or reload a model. The full real-frame inference above exercised `f434fce6`'s transport; the later admission guard was checked separately against the actual local runtime without spending another inference.

## Remaining boundaries

- No autonomous publisher or public-visibility confirmation has been proven. Keep #231's separate provider receipt / visibility states and no-blind-retry policy.
- Local analytics polling lacks separately established app authorization; connector handoff is explicit and scoped.
- Broad local creative quality, unrestricted Hermes tools and production AI Capacity registration remain unqualified. The bounded measured tasks above do not promote a general-purpose autonomous producer. Allocating 64K is not a full 64K retrieval/reasoning test.
- Night reference/research/content/analytics adapters are not implemented by task labels. Unsupported goals explicitly block and independent engineering continues. No automatic queue refill, unattended full-content production or overnight stability is claimed.
- Hardware temperatures are unavailable through the inspected interface. No thermal PASS is inferred.

See [night commands](persona-local-night-mode.md), [runtime contract](persona-unified-runtime.md), [current editorial style](persona-approved-editorial-style-2026-11-27.md), and [delivery incident](persona-delivery-incident-2026-11-27.md).


## 2026-11-30 — production recovery checkpoint (MASTER MISSION)

Canonical progress log: this file. Continue PR #233 / `feat/persona-local-recovery-20261128`; do not restart the installed model or recreate the studio. Prior runtime checkpoint `e37102a` passed all ten CI workflows. The new kernel changes below require their own CI and real-runtime cutover; tests alone are not production acceptance.

| Audit defect | Evidence / disposition |
| --- | --- |
| Shared job state | Confirmed: both dates used the same `run/night-state.json`. New authoritative state is `<board path>.night-state.json`; shared file is a compatibility mirror only. Independent-board regression passes. Global inference lock remains shared intentionally. |
| Stale RUNNING | Confirmed on failed November continuation. Controlled executor failures now save the original error and mark only their own task BLOCKED. Recovery refuses a live PID lease. Abrupt process death still needs verified checkpoint continuation. |
| Blocking child / frozen heartbeat | Confirmed in the actual old Canvas run. Existing renderer/test children now use bounded async spawn with output and time limits. Event-loop, timeout and output regressions pass; no replacement renderer introduced. |
| Premature technical PASS | Confirmed in old producer receipts. New `producer-receipt.json` is READY_FOR_RENDER, not PASS; final `execution.json` is withheld until export/QA finishes. Failure preserves the writer receipt and records FAIL. Worker advertises receipt compatibility before any model work. |
| Structured replies | Critic length constraints now match validation and raw replies are saved before validation. Actual corrected critic requests pass. New source-edit schema binds field paths to exact original values and restricts image choices to available, non-duplicating IDs. No-op edits fail closed. |
| Output budget | Source edits are bounded to eight patches / 2200 tokens instead of repeatedly reproducing a whole carousel. Original source, copy and art gates remain enabled. Real validation of this latest schema is pending the next unfinished correction. |
| Intermediate recovery | Completed writer, source-review and exact-PNG critic checkpoints have been reused on real jobs. A failed editor must not reuse its parent's completed-review marker. Source-bound mixed-script proper-name repair preserves original bytes and cannot guess unsupported spelling. |
| Canvas opening/export | Desk import now opens the selected production item directly. Two actual five-slide exports passed mobile preview/PNG hash checks. New writer-receipt protocol still needs runtime cutover after the current legacy process finishes. |
| Technical vs creative readiness | Source approval and publication remain author-only. Major real-PNG criticism triggers one editor correction; remaining defects block. No artistic or publication approval is granted by tests or model scores. |

### Actual materials and current work

Private root: `G:/Persona-Local-Intelligence/production/20261130-autonomous/run/`.

- November 30: `f0af2c4b-d6bd-4eae-8777-d08b3b70b9d7-CAROUSEL-2026-11-30/export/` contains Persona's five PNGs, contact sheet, caption, sources/provenance, music proposal and ZIP. Browser QA passed; all five real-PNG critic opinions exist. Status NEEDS_REVISION: the charango slide selected a piano photo.
- Its automatic correction `bf9bf11c-69f5-4275-abed-2615454781ac-CAROUSEL-CORRECTION` retained two actual model replies, but both were rejected for mismatched original fields. A Windows shared-state rename error masked the final failure. Do not regenerate the completed writer or five critic opinions. Resume the verified November producer after the kernel cutover.
- December 1: `34153dde-9651-41de-8a4a-a2790c1a3a9d-CAROUSEL-2026-12-01` resumed its actual completed writing after the exact source-bound `Кeanu` glyph repair. Persona completed source editing and another five-PNG Canvas export. Its five actual PNG critic reviews completed at 16:25 Moscow: task DONE, AUTHOR_REVIEW_REQUIRED, approved=false, published=false. This is one completed legacy-kernel production continuation, not two accepted new-kernel cycles. No duplicate execution is needed.
- Images are selected from existing provenance-backed illustrations, not newly generated. Original ten author references remain immutable. Music is a proposal with rights unconfirmed; no copyrighted audio is attached and nothing is published.

### Next permitted sequence

1. December review completed; preserve its final state and artifacts. Update the existing Worker only after confirming the process has ended.
2. When no browser export is active, update the existing Worker to support producer receipts (no Ollama/Hermes restart), then resume the verified November producer with the corrected source-edit schema. Reuse its saved PNG opinions.
3. Verify real export completion, heartbeat, interruption recovery and independent per-job state on the new kernel. Only then accept Stage 1 and require two actual completed cycles for Stage 2.
4. Continue the existing queue toward a five-workday reserve, then AI Capacity / Hermes qualification and the remaining mission stages in order. Do not treat these future steps as implemented. Cloud application subscriptions are not API authorization. No paid API, main changes, author approval, publication or shutdown is authorized by this checkpoint.


### 16:25 — first material available; kernel cutover next

December 1 completed with five PNGs, exact mobile preview/export hashes, contact sheet, public caption, source/provenance records, music proposal and ZIP. Machine outcome AUTHOR_REVIEW_REQUIRED; no author approval/publication. November 30 still requires the unfinished image correction. Source/critic malformed responses now get at most one structural repair; every raw response is retained, a second failure blocks, and critic repair shares the original request deadline. Targeted kernel suite: 74 PASS; editor suite: 24 PASS; TypeScript clean. Latest code/CI still must be verified after committing this follow-up.


### Runtime cutover and recovery in progress (16:28 onward)

The completed December process ended before the existing Worker was updated. Worker PID 16656 replaced only PID 14332; Qwen/Ollama and Hermes were not restarted. Actual preflight confirms producer-receipt compatibility. A fresh 390px browser read opened December output, checked all five PNG hashes against the saved exports, triggered zero downloads/model calls, and left approvals false. Evidence stays private in `artifacts/production-recovery-20261129/december-open-after-kernel.json` and its mobile screenshot.

November recovery PID 2932 / run `25be6630-f63f-4323-84b3-8e2bfb721230-CAROUSEL-2026-11-30` reused the verified writer, source check and all five saved PNG opinions. Its producer receipt is READY_FOR_RENDER, while final execution PASS is correctly absent during unfinished correction. The actual heartbeat advances in the job-specific state. December's FINISHED legacy state was migrated from its validated final log, retaining the source SHA, original timestamps and author flags, so the November run cannot overwrite it.

The unfinished correction is `bbe1dfc8-5f64-4b66-a493-c5607300215d-CAROUSEL-CORRECTION`; it must finish or fail in its current bounded run, without duplicate model work. The first retained reply contains unrelated text rewrites and no-op patches and was rejected. A later scoped-engine change, tested with the same regression suite, restricts image-only criticism to image selection and freezes the already checked public copy. That change is not hot-applied to the running process. Kernel regressions remain 74 PASS; real final new-kernel acceptance is still pending.


The export boundary now verifies that a reply bound to image-only critic feedback has not rewritten public copy, caption or citations, including legacy broad-editor replies. Violations stop before another Canvas/Vision run. Inner renderer error details are preserved in the task failure, not replaced by a generic export message. This does not interrupt the current model request; its complete raw result remains evidence. Kernel regression count: 75 PASS. No new artistic approval is implied.

### Free image sourcing continuation — implementation plan

Actual November scoped correction preserved all public copy but replaced the piano with an unrelated coin. Real critic rejected it; no further random bank swaps are justified. December is complete for author review. No active production inference remains; Worker 16656 and Ollama 5800 are preserved.

Ruling: extend the existing background provider with bounded free Wikimedia Commons search, initially CC0 / Public Domain only; no paid generation or automatic legal/artistic approval. Persona's local model derives the query from its own slide and critic feedback. Codex supplies no subject query or creative choice. Save immutable source bytes/hash/license metadata; expose only receipt-bound assets through the existing authenticated Worker; consume them in existing Canvas/IndexedDB. Other copy and renderer style stay frozen.

Plan (inline, no additional agents):
- [ ] Provider tests first: fixed hosts, bounded requests, license filtering, immutable hash cache, malformed/oversized rejection.
- [ ] Existing research/editor generates bounded search query, discovers real candidates, selects a candidate via existing image-only patch schema; preserve completed source/writer checkpoints.
- [ ] Existing handoff/Worker/Canvas accept only verified manifest assets and preserve provenance, with unit checks.
- [ ] Run targeted regressions and the real resumed Persona production. Retain all prior outputs and actual critic decision; never force a pass.
- [ ] Update this same journal with real results, remaining mission steps and launch commands.

### Post-cutover actual results and remaining material boundary

Scoped correction `0bb9040f-0d6b-4d51-8c80-82de6a2e3123-CAROUSEL-CORRECTION` (parent `3f58b0af-4be1-4e30-b028-11fe10ec2ae4-CAROUSEL-2026-11-30`) completed technically and preserved all checked public copy. Its coin photo still contradicts the charango slide. Actual local PNG critic correctly returns NEEDS_REVISION. This is a missing relevant asset, not permission to weaken the critic or rewrite content manually.

Free source photography is now integrated behind PERSONA_CAROUSEL_FREE_IMAGES=1 in the existing provider/research/Worker/Canvas route (commit 5c6a39b). Persona derives the search query; Commons supplies metadata/CC0 or Public Domain photo bytes; Persona chooses from those actual candidates. Receipt-bound authenticated serving and SHA verification precede existing IndexedDB/Canvas. Export provenance explicitly says source-photograph / not-generated; rights and author approval remain unconfirmed. No paid generation, manual subject query, caption edit or image selection by Codex. Existing paid image provider consent guard remains intact.

93 targeted server checks, 40 editor checks and web TypeScript PASS. Existing Worker updated only after no active production; PID 20092, Ollama 5800 unchanged. New real continuation PID 21108, run 7627dd23-192e-43c2-9864-678e3e87e632, correction 93e9b9e0-761e-4888-836e-5e419293ef3e-CAROUSEL-CORRECTION. Do not start duplicate inference. Its query/source results remain to be observed; no success claim yet.

Kernel recovery follow-up: dead-owner RUNNING lease is archived byte-for-byte, canonical state becomes INTERRUPTED and unfinished tasks BLOCKED; new controller requires explicit continuation. A separate per-board lock closes the alternate-output admission race before the resource await. Actual disposable child was terminated after its lease appeared, recovered, then completed the existing local test once with original lease archive intact. This is technical interruption verification, not a content/artistic test. All 15 night-mode tests PASS.

Independent narrow review confirmed one MAJOR recovery issue: low-resource/probe-error paths could overwrite a dead lease before archiving it. Recovery now precedes resource probing; both reproduced failure paths have passing regression tests. No further blocker/major was found in Commons serving, immutable storage or provenance. Real disposable-process kill/resume and alternate-output admission tests pass. Night-mode suite is now 16 PASS. December's five 390px previews were reopened after Worker update: exact existing PNG hashes, no inference, no export and no publication triggered (`artifacts/production-recovery-20261129/december-open-after-commons.json`). The first browser probe hit a transient revoked blob URL; bounded retry in the verification probe resolved it without changing application/rendering code.

### Free-image boundary, query recovery and reserve continuation

Persona's actual saved query was `Charango instrument close up` (175 model output tokens). The first query returned no eligible CC0/Public Domain candidate. Its exact raw response remains in correction `93e9b9e0-761e-4888-836e-5e419293ef3e-CAROUSEL-CORRECTION`. A single deterministic search fallback removes only generic photographic modifiers, retaining the model's subject. Query selection now has a draft/feedback/model/index-bound checkpoint; changed inputs fail closed. The actual prior raw reply was migrated without changing its query, recording its original SHA, so no completed inference was repeated.

Actual retry PID 12576 / run `5585fd4c-1b0e-49e7-8d55-8541f7759e40`, correction `07739d14-e7f0-40d9-b006-600389cd2eeb-CAROUSEL-CORRECTION`, reused that completed query. It stopped on Commons connection timeout before any image could be selected. Separate Node and Windows curl checks also timed out; DNS resolved dyna.wikimedia.org to 185.15.58.224. Proxy is disabled; no network/proxy settings were changed. Current external boundary is free-image-source availability, not permission to substitute unrelated pictures. Do not repeat the source/writer/query to diagnose this. Completed source/public copy remain preserved.

Existing batch now accepts `--reserve-start YYYY-MM-DD --reserve-days 5 --max-hours 12` and prepares separate existing date jobs/contexts, skips weekends and reuses verified completed dates. It calls the SAME runNightBatch/executor serially, uses the SAME shared inference lock, and does not add another renderer/orchestrator. No topics or creative copy are provided by Codex. Real readyCount requires DONE journal-bound execution, completed visual status, critic summary, browser QA and all five actual PNG hashes/dimensions; missing or blocked dates never count ready. Existing migrated December output passed this validator. Unresolved independent dates can continue with NEEDS_REVIEW; only known completed image-source failures are classified as per-publication blockers. Resource or unknown runtime failures stop. Completed-date evidence cannot trigger regeneration.

Independent review caught and corrected an initial reserve false-ready issue (controller FINISHED could contain BLOCKED); regressions now reject it. No remaining blocker/major found by the narrow reviewer. Current targeted suite: 104 PASS, TypeScript PASS. This is kernel/queue verification, not proof of five ready publications or two completed new-kernel cycles. Reserve execution and full later mission stages remain to be observed.

### 21:xx Moscow — updated mission continuation

New request `attachments/a272b870-1ede-4015-bfbf-93ed342b6b56/Вставленный текст.txt` continues this work, with actual Windows Hermes organization and AI Capacity integration next. Earlier reserve PID15908 ended before inference: December 1 reused successfully, December 2 source discovery failed, later dates remain queued. It was not a running five-day content factory.

A single installed-Chromium probe outside sandbox reached the actual Carter Burwell source with HTTP200, while native curl timed out on DNS. The default sandbox browser's NETWORK_ACCESS_DENIED was sandbox evidence only, not a public-site outage. Existing research/background providers now support opt-in `PERSONA_PUBLIC_SOURCE_TRANSPORT=chromium`: fixed public-host allowlists, JavaScript disabled, no credentials, no third-party subresources, bounded browser lifetime/response bytes and preserved exact source-byte SHA. It uses installed Playwright/Chrome, not another renderer or manual research. The actual existing fetchLocalEditorialPage read 60655 HTML bytes via this route; evidence is private `production/20261130-autonomous/source-browser-recovery.json`. Targeted suite105 PASS. No paid calls or publication.

Native Hermes chat remains open (21404/10696/2688; gateway21056), using `%LOCALAPPDATA%/hermes` with max_turns150/reasoning medium, not the old memory-only G profile. Do not restart or overwrite that user's session. Existing AI Capacity router checkout is `<project root>/capacity-local-validation`, not under artifacts. The previous capacity receipt explicitly says productionExecutorIntegrated=false; do not claim otherwise. No old benchmark was rerun. Next: finish source-transport recovery, provide the existing December output, then implement a short checkpointed/native bounded-tool Hermes task and actual routing through the existing Capacity module. Do not install models or move back to WSL.

### Bounded native Hermes adapter — prepared, not yet qualified as a producer

Actual installed SDK inspection initially hung before inference in importlib.metadata.entry_points() / plugin discovery; 90-second owned-child timeout preserved its45-second traceback. Only that owned inspection tree was terminated; user's native chat21404/gateway21056, Persona7548, Worker20092 and Ollama5800 were untouched. Native `HERMES_SAFE_MODE=1` disables unneeded plugin/hook discovery; `tools.tool_search.enabled: off` avoids three indirection tools for two checked operations. Actual inspection then finished in6.4s with exactly read_job_input/save_job_result and modelCalls0. This verifies tool availability, not real agent quality.

Existing local executor now has opt-in PERSONA_HERMES_CHECKED_ENABLED=1 / hermes-checked assignment, using installed native Python/SDK, the same night dispatcher/process runner/production lock, a separate shared inference lease, maximum4 SDK iterations/512 tokens per response, no external sockets/credentials/fallback and a900-second hard child deadline. Dedicated per-task context workdir persists across attempts. It reads one SHA-bound input and saves only one immutable bounded report. Full result content is committed atomically before a derived Markdown export; interrupted acknowledgements can settle from matched read/start events and exact hashes without another model call. No unrestricted shell, repository edits, publication or approval tools exist.

AI Capacity integration calls the existing `capacity-local-validation/packages/core/src/agent-capability-router.ts`, not a copied/new router. Installed model digest must match the old measured policy-only receipt. No new capability ratings or general creative qualification are inferred. Its actual runtime assignment and first real report are still pending. Native admission now requires the same11435/65536 profile and probes while holding the inference lease; recovered results explicitly retain their acknowledgement boundary. Independent review identified these two defects before a real run; targeted regressions now cover both. Latest verification124 Node checks+2 Python checks PASS; no autonomous-artistic acceptance is claimed.

Public-source browser redirect checks were tightened after review: Chromium CDP Fetch intercepts each redirected request before transmission; Playwright route alone did not do that. Actual fixed helper again read Carter source60655bytes successfully, with evidence `source-browser-cdp-recovery.json`. Policy tests reject private/unlisted redirects and excess hops; an actual adversarial redirect integration remains unperformed. These fixes will apply to newly started executors; the current legitimate publication continues undisturbed.

### Author handoff verification and bounded writer work (2026-11-30)

The completed December 1 legacy receipt was incorrectly described as unexported. Handoff now verifies the actual producer identity, export receipt, five PNG hashes and dimensions, browser QA and machine-critic status before showing AWAITING_AUTHOR_REVIEW. Superseded roots point to their actual correction instead of inheriting its readiness. Missing export evidence stays incomplete. This does not grant content/source/visual approval. The existing 390px mobile UI opened all five original PNGs with matching hashes, zero inference/export/publication calls; evidence: artifacts/production-recovery-20261129/december-ready-handoff-qa.json and december-phone-ready-handoff.png. Main Worker update is deferred until the ongoing December 2 export finishes.

The autonomous writer used to rewrite a structurally valid first response in full before its separate mandatory source/editorial reviewer. The autonomous caller now opts out of that redundant pass; invalid drafts, source review, corrections and author gates remain. Other callers retain their behavior. The active older production process was not interrupted or modified.

Targeted regression: 127 Node tests PASS, 2 Python checked-Hermes tests PASS, 40 frontend tests PASS, TypeScript PASS. Native SDK initialization previously qualified exactly the two permitted file tools in 6.4 seconds without inference; actual agent read/save qualification is still pending the production boundary. Do not equate that initialization check with successful autonomous work. The existing between-task STOP marker is owned by codex-hermes-qualification-boundary-20261130 and must be cleared only by matching owner before qualification/reserve resumption.

Native recovery follow-up: a completed failed SDK attempt left attempt-finished.json, and a later attempt's finally block could mask its true outcome with FileExistsError. Reproduced at the receipt boundary; retries now preserve the first receipt and append uniquely named, fsynced attempt receipts. Three Python regression tests PASS without loading Hermes or the model. This is not a claim that the pending live agent qualification has completed.

Managed local-inference admission follow-up: the existing screenplay writer, Script Doctor and preset director still used direct fetch defaults and could bypass the checked-Hermes/reference slot. Their default transport now uses the same boundedLocalRequest and configured mutex; explicitly injected test transports remain available. A disposable HTTP test reproduced the screenplay bypass (POST reached the server despite an occupied slot); after the fix screenplay and Doctor both reject LOCAL_INFERENCE_BUSY before sending POST. 52 related tests PASS. No live model call was made for these tests. This does not claim that a separately launched manual Hermes client participates in the managed lock.

A one-time operational continuation at artifacts/production-recovery-20261129/continue-boundary-qualification.mjs (PID 20872) waits for production PID 7548 to exit and its shared lock to be absent, removes only the owned between-task STOP marker, invokes the existing qualification board/CLI, and resumes the same five-date reserve regardless of qualification failure. No new dispatcher, renderer or creative task has been introduced. Its actual stage is recorded in G:/Persona-Local-Intelligence/production/hermes-qualification-20261130/continuation.json. The live Worker update was rejected by automatic review while the December 2 job is RUNNING; defer until that production boundary rather than bypassing the rejection. Original Worker PID 20092 is untouched.

Actual read-only Capacity preflight delegated to the existing TypeScript router and matched the live installed model digest: assigned local:qwen3.6:27b-q4_K_M for its measured publication-policy capability (qualificationOnly=true, modelCalls=0). Evidence: artifacts/production-recovery-20261129/capacity-native-assignment-preflight.json. Independent narrow review found no blocker/major in the three default-transport changes. This proves routing availability, not agent task completion.

Completed native-job reuse: the Node adapter unnecessarily probed/admitted the model before reading a fully saved checked result. A hermetic regression (probe deliberately unavailable, SDK forbidden) reproduced that failure. After exact job/input identity validation, completed result hashes and actual read/save events are now verified first and returned with reused=true/modelCalls=0. Corrupt results fail closed; ENOENT retains the prior incomplete recovery path. Executor regression: 16 PASS. This proves the offline reuse boundary; live short-agent execution is still waiting for the current publication. No model was invoked for this test.

### 2026-12-01 — original MASTER MISSION reconciliation (not a new plan)

Confirmed operational facts: the prior one-time continuation is FINISHED, but reserveExitCode=1 and reserve status FAILED; these are not production success. Native Hermes really called read_job_input and save_job_result and saved a 2,595-byte SHA-bound report in 840 seconds, without paid calls or approval. The real saved report was reopened through the existing adapter on December 1 with reused=true/modelCalls=0 (hermes-live-reuse-20261201.json); do not rerun this qualification. The original source and report remain unchanged. After the machine's services stopped, no active production controller remained; restored the existing isolated 11435 service and review Worker, without restarting an active job or reinstalling models. C had about 21 GiB free and G about 520 GiB; no cleanup was necessary.

Read PR comments 7287636728, 7289715004, 7290081148 and 7291137683. Their evidence/objections are retained in the existing artifacts directory. The Dec 1 independent NEEDS_REVISION is now a SHA-bound independent-editorial-feedback.json beside its original producer, not an author's approval. Actual reserve evidence returns technicalReady=true, ready=false, accepted=false for that version. Existing handoff labels it for editorial revision. A separate existing production job prepares the revision; no original PNG, caption or source was edited by Codex.

Reproduced source-stage failure: a valid unchanged-field observation was rejected as `Source correction must change the selected field`, stopping the whole reserve. Identity/source/bounds validation now precedes filtering; unchanged fields are recorded separately and never counted as corrections. Stale originals and unresolved visual/editorial feedback still reject. Bounded repeated editorial failures are isolated as EDITORIAL_REVIEW_BLOCKED so independent dates may continue. Saved model replies may be revalidated against their exact prior fields after a technical fix, with zero inference; actual Dec 3 replay exposed SOURCE_COVER_CONTEXT, so it remains blocked rather than weakening the cover rule. Invalid long body proposals now identify the offending fields for the existing one bounded retry.

The explicitly requested independent review revision uses the SAME writer, source checker, Canvas, receipts and author gates, with a single bounded rewrite from the saved draft. A localized title must be found on a fetched allowlisted public source, not invented. Explicit light lower panels affect only this revision and participate in its content/design hash; old Cream examples remain unchanged. INTERNAL_REVIEW found three deterministic integration issues (source checker rejecting an already applied rewrite; parser discarding light panel choice; reserve checking feedback on the wrong exported producer). All three have targeted fixes and regressions. External Claude is not configured and is not required.

| Original mission obligation | Actual state / retained next acceptance |
| --- | --- |
| 0–1 Recover work and apply audit | Same branch/PR; originals/checkpoints preserved; current bounded source fix under verification, no new architecture. |
| 2 Dec 1, Dec 2 and five-date reserve | Dec 1 original independently NEEDS_REVISION; revision job prepared. Dec 2 has actual export with machine NEEDS_REVISION and a failed correction checkpoint. Dec 3 source checkpoint blocked; later independent dates remain queued. No accepted reserve claim. |
| 3 AI Capacity OS | Existing measured local policy routing and actual checked-file execution evidenced. Broader role qualification and automatic cross-product/Codex handoff remain required; subscriptions do not imply API access. |
| 4 Native Hermes/Qwen | Real short read/save PASS and actual saved-result reuse PASS. Keep installed Windows profile/context. Full director task and controlled live mid-task interruption remain required; no need to repeat the passed benchmark. |
| 5 Existing task/result/phone UI | Review Worker restored; handoff preserves technical/independent/author distinctions. General goal/priority/time launch and safe-stop experience still incomplete. Phone decisions are browser-local; version-bound cross-device decision round trip remains required, not claimed as live sync. |
| 6 Shared creative memory | Existing reference bank and previous creative results preserved. PR feedback recorded with source/version provenance. Relevant-context retrieval and separating hypotheses from confirmed author choices remain mandatory. |
| 7 Shoot-ready original director brief | Still required: one concept, exact dialogue, acting objectives, shots, wardrobe, props, specific light/camera/audio/edit/color/music/subtitles. The seven prior creative faults remain acceptance criteria; no generic five-concept rerun. |
| 8 Real Reel | Preserve all original takes and existing short assembly; full original-media/ASR/cut/color/audio/subtitle/export/reference acceptance still required. No fabricated transcript or unlicensed music. |
| 9 Distribution/observations | No publishing or scheduling permission. TikTok manual until visibility is independently evidenced. Existing Metricool collector/observation contract retained; today's bounded heartbeat was blocked by the then-unavailable Worker and did not overwrite history. Do not repeat strategy analytics. |
| 10 Night autonomy | Reuse existing dispatcher, bounded executors, checkpoints and reserve. Completed administrative continuation is not evidence that every product succeeded. Continue independent jobs after isolated editorial failures; report actual results. Telegram result delivery and explicit-opt-in shutdown remain outstanding; shutdown is not authorized. |
| 11 Limit economy / wider backlog | No paid calls, main changes, source deletion, model reinstall or elaborate AI court. Local executor currently has checked-file tools, not arbitrary coding authority. Life OS, Erika and DiveM stay on the original backlog and must not displace current publication acceptance. |

Next in the original order: launch the saved Dec 1 editorial revision through Persona, then continue Dec 2's failed editorial stage and the existing reserve; inspect actual exported artifacts before calling anything ready. Continue independent engineering against the above retained acceptance criteria while the single local model slot is occupied. No new creative publication text is supplied by Codex.

Follow-up acceptance details: comparisons for a completed rewrite now use explicitly ordered public field values, so reordered JSON keys are not an editorial change. A distinct handoff→parser→renderer regression verifies the light presentation reaches final slides and changes their hash; reserve regression verifies feedback on the actual exported correction, not just its root. Scoped source/editorial correction paths freeze unaffected fields: Dec 2's recorded cover-only feedback can revise its headline/image without rewriting unrelated bodies. Publication-specific editorial failures remain blocked, never PASS, while later independent dates continue.

The localized-title page was available to the connected read-only web tool, but both encoded and canonical URL attempts timed out through the installed local source transport. Stop repeated requests. The production context keeps the original title and an explicit LOCALIZED_TITLE_SOURCE_UNAVAILABLE warning until a source can be verified; the Russian-title requirement remains outstanding, not silently waived. This external limitation must not prevent improvements to the remaining draft or independent publications.

The next operational continuation invokes only the existing CLI in order: Dec 1 saved-draft editorial revision, Dec 2 scoped cover correction from its saved producer, then the existing date reserve. It distinguishes CLI/process completion from blocked/author-review product status. The broader original mission obligations above remain mandatory after these steps; this is not a replacement plan or a claim that the entire mission is finished.

Live continuation exposed a checkpoint identity bug before any Dec 1 model request: the caller hashed insertion-order JSON while generateLocalDraft first canonicalized the allowed context-key order. Actual values matched but context SHA did not. Reproduced with the existing isolation function in the revision regression, then fixed by hashing/passing that same canonicalized prompt. 58 relevant tests PASS. No successful generation was repeated. The active Dec 2 correction remains untouched; an owned between-task STOP and the existing one-time boundary helper queue the corrected Dec 1 retry before further reserve work. Completed Dec 2 attempts are reused rather than rerun. Boundary status: G:/Persona-Local-Intelligence/production/editorial-continuation-20261201/boundary-resume.json. No generic cross-product/Codex executor is implied.

### 2026-12-01 — bounded correction protocol and actual audio completion

The observed Dec 2 source reviewer emitted eight alternatives for the same assetId path, correctly rejected by the existing duplicate-path guard. New structured responses use an object keyed by allowed field paths, so the schema cannot solicit an array of competing edits for one field. Existing saved array responses remain readable and retain duplicate/stale-original/source/bounds checks. Map and legacy regression coverage passes. The live attempt was not interrupted or retrospectively declared successful.

The owned boundary continuation completed its handoff after Dec 2 stopped; Dec 1 revision now runs in a8c17ce4-9788-43de-9304-0e3c450356c3-CAROUSEL-2026-12-01 (controller 9444, parent 4700). Its canonical checkpoint, not these historical PIDs, determines current state. After this step the existing CLI reuses the already attempted Dec 2 correction, then continues the existing reserve. No new dispatcher, publication or author approval.

Existing persona-finish-reel now supports explicit audio-only finishing of an evidence-SHA-bound MP4. Exactly one video/audio track is required; extra tracks fail closed. It copies encoded video packets, measures loudness, applies measured normalization and at most one corrective calibration, with the existing Stage Cache. Originals, old renders and subtitle-review requirements remain unchanged. Actual result: G:/Persona-Local-Intelligence/production/video-audio-final-20261201/PERSONA_REEL_AUDIO_REVIEW_CALIBRATED.mp4; SHA 0cfec30dbc6d7c440c775000153dfdf9b3270a60618fbb6a5ad59368e536c85e; 54.8 seconds; -14.04 LUFS; -1.51 dBTP; encoded video packets identical. This is the preserved two-take assembly, NOT a six-second clip or a completed artistic edit. No music added; trustworthy captions and artistic acceptance remain outstanding. The automatic end-to-end invocation reused verified completed audio stages (HIT), not a newly invented render. Exact measurements/lineage: AUDIO-FINISH-RESULT.json next to the file and artifacts/production-recovery-20261129/audio-stage-recovery-20261201.json.

Verification: 131 production/core Node tests PASS; source-review and existing Reel-finisher suite 26 PASS, one Windows symlink test SKIP. Real native FFmpeg tests passed, including original video preservation and rejection of additional subtitle tracks. Narrow independent code review: CONTINUE, no blocker/major found. These technical results do not establish creative or author approval. All unfinished obligations in the reconciliation table above remain open.

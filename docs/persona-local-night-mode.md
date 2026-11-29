# Existing local batch — guarded night adapter

This reuses `persona-task-dispatcher`, `persona-task-journal`, `persona-local-executor` and the existing ProductionJob mutex. No second task store or render engine. Execution permits the original allowlisted Node tests and explicit production tasks with `execution: {"type":"reference-index"}`. Model-generated commands are never executed. Reference tasks use the existing local index, at most one newly analyzed frame per task, and preserve unconfirmed status. Cache/model/loopback profile come only from the operator's environment, never arbitrary board paths. Missing configuration refuses execution; there is no cloud fallback. The five-goal example still blocks other unimplemented capabilities.

Reference inference has a bounded deadline of up to 30 minutes (cold load plus inference); safe stop waits for the current operation and starts no next task. Each frame checkpoint survives interruption. Ambiguous RUNNING tasks still become BLOCKED on restart rather than being silently repeated. Technical DONE is not artistic approval or proof the entire bank is analyzed. An actual cached real-frame task completed, persisted its evidence, and restarted with zero duplicate executions; a subsequent STOP also executed zero tasks.

`execution: {"type":"local-draft","target":"persona-audit"}` also permits bounded, unconfirmed structured reports for exactly `persona-audit`, `topics`, `carousel`, `tiktok`, or `life-os-audit`. The operator supplies UTF-8 JSON context files with these fixed names through `PERSONA_NIGHT_CONTEXT_DIR`, maximum 24,000 bytes. No arbitrary board paths, shell commands, paid fallback or model-proposed commands execute. Reports go to `draft.json` with an artifact SHA in the execution receipt. DONE means a report was saved, never that code changed, facts were independently verified, PNG were rendered or content was approved. Truncated/invalid model output fails instead of becoming a successful draft. Carousel image/render gaps must remain explicit blockers.

## Commands (PowerShell)

Copy `config/persona-night-board.example.json` to a private state folder before the first run. Keep that same board on restart. Example:

```powershell
.\start-night-mode.ps1 -Board 'G:\Persona-Local-Intelligence\night\board.json' -StateRoot 'G:\Persona-Local-Intelligence\night\run'
.\night-status.ps1 -StateRoot 'G:\Persona-Local-Intelligence\night\run'
.\stop-night-mode.ps1 -StateRoot 'G:\Persona-Local-Intelligence\night\run'
```

Paths are explicit parameters; `G:` is an example, not a required drive in implementation. Temp/output stays in the selected state directory. No Windows service, global environment or power-plan changes. The launcher opens no visible helper window.

## Safety and current limits

- At least 4 GiB available RAM, 1 GiB free on the system drive, 10 GiB on the working drive; no more than one loaded model larger than 8 GiB. Unknown measurements refuse unattended work. Individual heavy-model loaders need stricter model-specific headroom.
- One runner, priority/dependency selection from the existing board, durable revision journal, heartbeat, at most 50 tasks / 12 hours / two prior starts. No automatic retry of an ambiguous interrupted task.
- On restart RUNNING becomes BLOCKED for inspection. Completed tasks stay DONE and are not repeated. Unknown mutex ownership remains blocked. No forced stale-lock removal.
- Safe stop waits for the bounded current test (up to two minutes), then starts no next task. Morning summaries describe technical execution, never author acceptance.
- No persistent daemon/automatic refill or local inference handler is claimed yet. Reference analysis, source discovery, content generation and analytics need their existing adapters plus **verified** model/provider capability before unattended activation. The example task labels alone do not implement those operations.
- Controlled tests cover resource refusal, restart, dedupe and safe-stop behavior. Actual overnight stability and hardware temperatures are separate gates. If the Windows system disk is nearly full, the start command intentionally refuses to run.
- Some Windows installations prohibit unsigned `.ps1` files in a new shell. Do not change that policy or bypass it automatically. The equivalent existing Node command works without PowerShell script permissions: `node tools/persona-local-batch.mjs --night --input "<private board.json>" --output "<state directory>" --max-tasks 50`. The provided PowerShell wrappers were also checked in the already authorized host session; this does not grant new shells permission.

## Carousel draft recovery

The local producer saves `response-N.json` before parsing and a separate `generation-N.json` after validation. A structurally valid JSON response is insufficient: explanatory text severed at a grammar character limit blocks delivery, including legacy successful receipts. The transport schema leaves room to finish a sentence; the editorial validator requests shorter complete copy instead of trimming words. Existing illustrations are labelled as reused by source hash regardless of their new slide order.

The normal carousel operation has two bounded passes of the same model, explicitly **not independent criticism**. The trusted executor API can resume a saved checkpoint with the exact same model and source-context hash for one correction. Only rounds 1–2 may be resumed; round 3 cannot recursively retry. Keep the original checkpoint and any supplied revision notes as evidence. No source or author approval is created. A blocked report stays blocked even if inference and saving succeeded.

For these production operations, safe stop waits for the current bounded operation: up to 30 minutes per model request and 60 minutes for the two-pass carousel operation. The two-minute limit above applies to allowlisted Node tests, not a 27B-model production request.

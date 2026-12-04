# Persona production: continue stages, never replay finished writing

Use the existing `tools/persona-local-batch.mjs` queue and the existing Editorial Desk / Canvas export. No alternate editor, renderer, author approvals or publishing path is introduced.

## Private runtime configuration

Keep the installed local model/profile, Chrome/Playwright paths, publication-history file and reference-bank path in a private Node env file. Paid provider keys must be empty. `PERSONA_EDITORIAL_HANDOFF_DIR` must match the running Worker's configured handoff directory. All dated jobs use this shared output directory: the existing live-owner lock prevents concurrent production. `PERSONA_PRODUCTION_HISTORY_ROOT` points to the private dated job directory containing those artifacts.

Before inference the executor verifies the localhost Worker and its authenticated read-only handoff endpoint. It fails before expensive work if the result could not be opened.

## Continue a saved job

```
node --env-file=PRIVATE_RUNTIME_ENV tools/persona-local-batch.mjs --night --input JOB_BOARD --output SHARED_HANDOFF_DIR --max-tasks 1 --resume-from SAVED_RUN_DIRECTORY
```

Explicit continuation is limited to one task. A completed writer requires an immutable draft/receipt hash pair or matching `writer-result.json` and `writer-stage.json`. Changed artifacts are rejected. A complete source/editorial stage is reused only when its review and resulting draft hashes match. Finished writing, source collection and topic selection are not repeated.

The real-PNG critic resumes per slide using the exact PNG, model/profile, policy and original-reference identities. Conflicting cached opinions fail closed. Every completed opinion is saved before the next request. These are machine recommendations, never author approvals. Major real-PNG criticism is returned automatically to the same editor once. The original revision remains intact; the corrected sibling has its own receipt/export and reuses unchanged critic opinions. Remaining major defects block the task instead of marking it DONE. `production-result.json` identifies the latest export and its actual review state.

Editorial remarks can be passed with `--editorial-feedback PRIVATE_FEEDBACK_JSON` together with an explicit checkpoint continuation. The file must bind the publication date and producer SHA-256, and contain only a `remarks` array. Persona proposes the changes; Codex never supplies replacement slide text or selects replacement images. A critic-reported image mismatch can be corrected only by selecting an existing ID from the supplied provenance-backed asset catalog; invented assets are rejected. Changed feedback invalidates only the editorial stage. The source editor retains original production requirements and gets one bounded corrective attempt on invalid proposals. A missing participant role on an autonomous cover is rejected.

## Next publication, without supplying creative material

```
node --env-file=PRIVATE_RUNTIME_ENV tools/persona-local-batch.mjs --night --carousel-date 2026-12-01 --output PRIVATE_DATED_JOB_DIR --max-tasks 1 --wait-for-slot
```

`--wait-for-slot` waits at most four hours for the existing shared lock, without model calls or task changes while busy. Without this flag a busy slot fails immediately. `--prepare-only` creates and validates the queue/context without model requests. The context contains only the production workflow and date; Persona selects the topic and writes/reviews the content itself. Existing jobs and DONE tasks are preserved. Export dates come from the job, not a hardcoded date.

Verified pending drafts are excluded from duplicate topic/source selection, separately from provider-reported publication history. Unused actual fetched sources can be reused for up to 72 hours with the original fetch time and provenance; this is explicitly a cache hit, not a new web verification. Otherwise bounded free-source discovery is used.

The author must still approve facts, caption, images and music rights. Missing sources, invalid copy, insufficient resources or incomplete QA remain visible blockers. A prepared queue or green unit tests do not prove artistic acceptance or a completed second real publication.

Mixed-script proper names have one deterministic repair: only visually confusable letters are replaced, only if the complete capitalized Latin name occurs verbatim in the supplied source. Raw model responses and original checkpoint bytes remain unchanged; repairs are recorded separately. A technically complete checkpoint blocked solely by this glyph defect may continue after all copy gates pass. Unknown words, other blockers and tampered receipts remain rejected. This does not grant source or author approval.


## Production kernel recovery (November 30)

Authoritative heartbeat/status lives beside each board at `<board>.night-state.json`. The shared `night-state.json` remains a compatibility mirror, not the job database. Transient Windows rename contention has bounded retries; a failed mirror cannot overwrite the original executor error. Recovery refuses a live lease.

The unchanged Canvas renderer runs as an asynchronous bounded child, so the controller heartbeat can continue. `producer-receipt.json` proves only writer completion (READY_FOR_RENDER). Final technical PASS/FAIL is recorded in `execution.json` after export/QA; an interrupted renderer leaves the writer checkpoint recoverable. Update the existing Worker before using this protocol; preflight refuses an older Worker before inference.

Source-edit grammar binds each patch to the exact original field and available non-duplicating image IDs. Up to eight patches are permitted; unchanged patches are rejected. This does not replace source review or author approval. See the dated section in `persona-local-recovery-2026-11-28.md` for the current runtime and uncompleted acceptance steps.


A critic whose substantial findings concern only image relevance now returns a bounded `visual-assets` scope with explicit slide indices. That scope can change only those asset IDs, must choose a different available image unused by another slide, and cannot rewrite the public text, caption, music or citations. Its response budget is smaller than full editorial review. Other kinds of criticism retain the full bounded editorial route. Missing replacement material blocks before inference.

## Five-workday reserve through the same queue

```
node --env-file=PRIVATE_RUNTIME_ENV tools/persona-local-batch.mjs --night --reserve-start 2026-12-01 --reserve-days 5 --output PRIVATE_PRODUCTION_ROOT --max-hours 12 --wait-for-slot
```

`--prepare-only` prepares independent date boards and contexts without inference. Weekends are skipped. Completed dates are reused only with verified final export evidence; no material is approved or published. The reserve uses existing runNightBatch/executor sequentially, not a second production engine. `reserve-<start-date>.json` separates controller completion from actual readyCount; unresolved dates produce NEEDS_REVIEW. The five-day count describes requested jobs, never five ready materials. Date boards, checkpoints and author decisions remain unchanged when already present.

`PERSONA_CAROUSEL_FREE_IMAGES=1` enables free Commons photography during image-only correction. Persona supplies the query and selects from actual eligible assets; paid image generation stays consent-gated. Initially only CC0/Public Domain images are eligible. Source and license metadata, immutable bytes and SHA are preserved. Cached photos enter the same authenticated Worker, IndexedDB, Canvas and provenance export, explicitly marked not generated. A missing source or network failure blocks that publication rather than inventing images or granting approval.

`PERSONA_IMAGE_QUERY_RECOVERY_DIR` can point to an existing completed `image-query-selection.json`; model, checked draft SHA, feedback SHA and slide indices must match. This resumes the query without another model request. It must be cleared for unrelated publications. Do not replay completed stages or copy a query to a different subject.

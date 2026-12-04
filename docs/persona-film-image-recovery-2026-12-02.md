# Film image retrieval recovery — 2026-12-02

Scope: existing PR #233, Good Fortune continuation. No new editor, renderer, paid provider, public release or author approval.

## Proven cause

The image-query controller excluded real film publicity, then refined an empty search to a single word mined from the article (`prefer`, `choir`, `strings`). The Commons search shortened context further. A permissible license and a matching word were incorrectly sufficient to admit unrelated photos.

## Correction

- Keep the selected original work title and each slide headline/body in every query; missing work context blocks retrieval before network/inference.
- Fetch the studio's exact film gallery, verify film identity and restrict every browser redirect to the studio/CDN allowlist.
- Keep source URL, original bytes/SHA-256, film identity, actual photo credits and available terms evidence.
- Send the real candidate image thumbnails to the existing local Vision model. Reject uncertain, duplicate or wrong-work selections. Maximum two retrieval attempts; an unchanged rejected pool cannot cause another inference.
- Preserve a content/model/feedback-bound image-selection checkpoint and verify original bytes on resume. Old single-word query checkpoints are not reused.
- Keep portrait publicity posters uncropped inside the same Cream photo window; preserve the normal crop for landscape stills.
- Pass official source photos through the existing Worker → Editorial Desk → Canvas export without labelling them generated. Preserve private-review restrictions in exported provenance.
- A specific stopped task can resume with explicit checkpoint/task arguments and max-tasks=1. The global STOP remains present; unrelated jobs cannot start through this override.

## Verification

110 targeted Node tests PASS; 23 frontend tests PASS; web TypeScript check PASS; actual review frontend build PASS. Real local source intake obtained four full-resolution Good Fortune stills and one official poster; rejected undersized previews. The production run is recorded separately in the canonical night-state file and must not be inferred successful from tests.

## Observed production correction

The real local source checker returned eleven proposals despite the object schema maxProperties=8. The controller rejected it without mutating the draft. The outgoing contract now uses a bounded array (maxItems=8), retains unique-path/value/source checks, and gives actionable count feedback. Legacy map checkpoints remain readable. The active retry was not restarted.

## Limits

The current official-gallery adapter supports Lionsgate's verified public gallery, not arbitrary studios. Other providers fail closed. The terms endpoint was unreadable; public availability is not a license grant. These copyrighted images remain `PUBLICATION_PERMISSION_UNCONFIRMED`, `private-author-review-only`. Author/legal clearance is still needed before publication.

The local model's image opinion and self-edit are not independent artistic approval. No CONTENT_PASS, SOURCE_PASS or VISUAL_PASS is granted on the author's behalf.

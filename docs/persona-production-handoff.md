# Persona production handoff — 29 November 2026

## Existing production route

Completed local producer artifacts → authenticated Worker `GET /editorial-production` → **Create carousel from research / Receive production results** → existing Editorial Desk. Configure `PERSONA_EDITORIAL_HANDOFF_DIR` to the completed run directory. This reader never starts inference, changes a task journal, or repairs producer files. Receipt/content/hash disagreement blocks import. Import is idempotent by artifact SHA; reopening never replaces author edits.

New production uses the approved Cream Editorial contract (Literata/Golos Text). Archived constructors retain their original styles. Source URLs remain unreviewed, all author approvals remain false. Missing caption is preserved as missing; image requirements are not image assets. Export requires actual media. Music selection and rights are separate, currently unverified.

The completed FULL-3 output for the Whiplash short is accessible through this route: five slides, two distinct source URLs, no overall caption or delivered image files. It is **not a finished next publication**. Its asset instructions require the actual 2013 short and prohibit substitute frames. No paid generation or additional local inference was run to fill this gap.

## Factual review boundary

Direct primary-source checks on 29 November:

- [Sony Pictures Classics, 18 January 2014](https://www.sonypictures.com/corp/press_releases/2014/01_14/011814_whiplash.html): the short used a scene from the feature script as proof of concept; screened at Sundance the previous year; won Short Film Jury Prize for U.S. Fiction.
- [AFI interview](https://www.afi.com/news/the-afi-interview-whiplash-director-damien-chazelle/): describes an 18-minute short and teacher/student relationship. Chazelle's editing/rhythm comments later in the interview concern his approach to cinema; the source does **not** specifically attribute that statement to the short. FULL-3 slide 4 makes that narrower claim and needs correction before source approval. Original producer output is retained unchanged.

This technical/source inspection grants no author SOURCE_PASS, CONTENT_PASS or VISUAL_PASS.

## Phone review

Start the existing combined launcher with `--phone-address PRIVATE_IPV4`. Default remains loopback only. The launcher prints a private pairing link; opening it sets a local session cookie. API health/token access requires pairing on LAN; original token and origin checks remain. Do not forward this link or expose port 3000 publicly. This is home-network HTTP, not an Internet review service. Physical-phone firewall/reachability must be confirmed by the author.

LAN HTTP lacks browser `SubtleCrypto` and `randomUUID`. File SHA-256 falls back to the authenticated **local** Worker streaming hash endpoint; UUIDs use `getRandomValues`. Neither falls back to skipped verification or weak random IDs. Existing local preview/export remains the same Canvas route.

Author decisions and originals are stored per browser. The existing full Persona backup/export is the transfer mechanism; phone approvals are **not** silently synchronized to another device. Restarting the review server invalidates pairing, not local editorial data.

## TikTok external blocker

Read-only planner inspection of the latest automatic attempt: requested public privacy and reported PUBLISHED. Account and publication identifiers are retained only in private evidence outside Git. The five delivered assets are JPEG, 864×1080; the former PNG format failure does not explain this attempt. HTTP 200 oEmbed was also obtained for both this attempt and an author-supplied manual control; that is **not proof of public visibility**.

The connected planner exposes no native publish ID, moderation/failure trace, or final privacy readback. Next evidence needed: Metricool support/native status trace for that exact planner attempt. Do not infer shadowban, moderation rejection, or an unaudited API client from this receipt. No repost, deletion, privacy change or support message was sent.

See [TikTok status API](https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status) and [photo posting API](https://developers.tiktok.com/doc/content-posting-api-reference-photo-post). Analytics ingestion is documented in `persona-observation-collector.md`; it does not establish visibility.

# Persona: scheduled observation handoff

The active Codex heartbeat collects at 09:00 Europe/Moscow through the already connected Metricool MCP. It does not use the night model, publish, interpret strategy, or buy API access. Direct native Metricool REST authorization is absent; the MCP connection does not supply an app token. Official REST access requires Advanced/Custom: https://help.metricool.com/basic-guide-for-api-integration-r97af . This is a Codex-scheduled collector, not a standalone Worker login; it requires the desktop automation and connected service to be available. The exact account selector stays in private automation configuration, never public documentation.

Probe the existing local Worker at `http://127.0.0.1:3000/persona-worker` or `http://127.0.0.1:47832`. Stop with BLOCKED if unavailable; do not start/restart services. Read `/health`, keep its token out of reports, use `X-Persona-Worker-Token` for requests. `GET /publication-observations` must exist before collection.

Select only the exact connected Metricool brand named in private automation configuration via getBrandSettings. Get at most seven days, once per platform. Confirm actual post types via getAnalyticsAvailableMetrics; request the type field as an extra column, group confirmed types, then remove that extra column from the normalized rows. Unknown type means skip, never guess from URL or caption. Reels require their own supported field contract; do not mix them into Instagram posts. No statistics interpretation or reposts.

Exact normalized field order, reused by the existing browser decoder:

- Instagram posts: `IGPO06,IGPO28,IGPO14,IGPO13,IGPO08,IGPO27,IGPO15,IGPO29`.
- TikTok posts: `TKPO03,TKPO07,TKPO11,TKPO08,TKPO09,TKPO10`.

POST `/publication-observations` with `{version:1,provider:"metricool",platform:"instagram"|"tiktok",format:"carousel"|"photo"|"reel",observedAt:"actual ISO query time with timezone",fields:[exact order],response:{rows:[...]}}`. No empty packets: DATA_UNAVAILABLE is not zero. Keep nulls. Do not invent publication time, canonical content identity, visibility or approvals. Bound to one pass and no endless retries. Authentication/format/provider failures must retain history.

Worker stores immutable SHA-named envelopes under its existing output root. Repeats deduplicate; changed artifacts block instead of silently replacing data. Life OS Content Hub reads the inbox on mount and every five minutes; the existing history decoder validates the complete batch before one atomic browser-storage write. Importing metrics does not prove public TikTok availability. Observation capacity is bounded; archival needs explicit handling, never deletion.

The scheduled run itself is not accepted as successful until a receipt exists. Real-media connector-to-Worker-to-mobile ingestion is tested using preserved actual observations, without re-querying or analysing historical statistics.

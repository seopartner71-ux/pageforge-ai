# Serper balance-error review

## Rule
An empty Serper search balance must be shown as unavailable search data, not a server crash or a measured SEO result. It is separate from users' app credits; manually supplied competitors and completed reports must remain unchanged.

## Places inspected in source
- Dashboard automatic competitor search (`AnalysisForm`, `find-competitors`): corrected explicit unavailable response and RU/EN warning; existing manual URLs are preserved.
- Single/batch/repeated page audits (`DashboardPage`, `seo-analyze`): corrected both automatic competitor discovery and semantic-cluster discovery; a required search with exhausted credits stops the new analysis as failed before saving results or deducting credits. The caller now checks error payloads even on HTTP 200.
- Intent check (`IntentPage`, `check-intent`): corrected exhaustion handling before saving an empty intent matrix; existing caller displays the returned error and clears loading.
- Blog-topic generation (`blog-topics-worker`, `BlogTopicsPage`): already returns null competition and marks unchecked SERP; real DataForSEO difficulty remains independent. No fabricated competition on provider failure.
- Blog-topic recheck (same files): corrected exhaustion handling; reports a clear error rather than generic 502 and does not overwrite the topic on failure.
- Semantic-core background generation (`semantic-core-worker`, `SemanticCorePage`): corrected required SERP collection so exhaustion reaches the existing job error handler rather than generating clusters from unavailable SERPs. Optional competitor expansion returns no rows and adds no invented competitor data.
- Standalone semantic clustering (`semantic-core`): already exposes `method` as `ai` or `keywords` when SERP is unavailable; no page caller of this endpoint was found. No change to its explicit fallback.
- Generic analytics modules (`analyze-module`, `ModuleAnalysisPage`): already records provider failure in evidence notes, optionally uses DataForSEO, and labels unavailable SERP conclusions as expert estimates; the page displays those notes.
- SERP history (`serp-history`, `SerpHistoryPage`): already returns `no_credits`, displays a Serper-specific warning, stores only nonempty current results, and avoids charging when there is no useful data.
- Admin API status (`AdminPage`, `serp-history?action=health`): already recognises empty Serper credits and points to Serper billing, not app credits.
- System diagnostics (`system-check`): already marks Serper's failed probe as an error and reports the provider response rather than a successful search.
- SQL migrations and Drizzle source: search found only a Serper settings seed, no database function making Serper calls.

No saved reports, account permissions, API keys, settings, or example data were changed. Only newly invoked flows use the corrected handling.

## Verification
- Four regression tests passed for the reported 400 balance response, unrelated provider errors, shared required-search propagation, and successful responses.
- Signed-in live dashboard search on rdr71.ru returned HTTP 200 with `SERPER_INSUFFICIENT_CREDITS`; the visible warning appeared, an entered manual competitor remained unchanged, and the button became usable again with no uncaught browser errors.
- Remaining flows above were checked in source, not run end-to-end against live projects.
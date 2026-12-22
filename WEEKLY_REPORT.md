# VONEER Weekly Report

**Initial baseline · 15 December 2026**

## This week’s research outcome

- Verified the current repository’s single-file upload → MongoDB job queue → FFmpeg worker → S3/R2 or temporary ZIP workflow.
- Confirmed the HLS test player is rendered for signed-out users and can offer signed-in users a quick route into transcode.
- Compared public alternatives: Mux, Cloudinary, AWS Elemental MediaConvert, Bunny Stream, Cloudflare Stream, api.video, Encoding.com, and self-managed FFmpeg.
- Selected small LMS/EdTech teams with existing object storage and instructor-uploaded course video as the first segment to test.
- Wrote seven research baselines. No production code was changed; no companies were contacted; no services were purchased.

## Findings and confidence

| Finding | Status | Confidence / caveat |
|---|---|---|
| VONEER currently implements HLS output capped at 720p, optional ABR/audio/AES-128/sprites, and delivery to customer S3/R2 or a temporary ZIP | Verified in local code | Does not verify the live deployment or successful production behavior |
| Storage ownership is VONEER’s clearest possible wedge | Supported positioning hypothesis | Customer preference and willingness to pay are not established |
| Competitors commonly bundle storage and delivery or require provider-specific setup | Verified from official pages/docs | Products and plans evolve; verify before quoting |
| Current “zero retention” language is broader than the inspected crash-cleanup behavior supports | Verified code gap | Need production logs and failure-path tests to establish actual retention behavior |
| URL input is suggested in UI but not wired into job submission | Verified code gap | Fix or remove claim before using URL ingestion in marketing |
| A public HLS player is useful as a free discovery tool | Product hypothesis | Search and conversion impact must be measured after indexing and traffic |

## Decisions

1. Keep batch and scheduling out of the foundation until multiple qualified prospects demonstrate recurring volume or an urgent scheduling use case.
2. Do not position VONEER as a hosted video service, complete Mux replacement, DRM product, or proven cost reducer.
3. Treat free beta use as the immediate CTA until live paid checkout and fulfilment are confirmed.
4. Prioritise retention/recovery truth, job observability, and copy accuracy before scaling promotion.

## Next week’s small experiments

1. Build a list of 15–20 qualified prospects with links proving video upload and playback; include India and international teams. Keep storage/provider and existing processing unknown unless a source confirms them.
2. Ask for 5 discovery conversations through appropriate public channels; manually review every outreach message and respect declines.
3. Invite one team to test one representative file to a scoped S3/R2 bucket. Record queue time, processing time, output shape, failures and customer reaction.
4. Check Search Console after page crawl/indexing: player impressions, query terms, clicks, and paths to the workbench. Do not assume the page ranks just because it is public.
5. Internally inspect worker crash cleanup, orphan staging cleanup, credit settlement, URL-input UI mismatch, live payment state, and product copy. This report proposes verification; it does not authorize code changes.

## Open questions

- Which real customer workflows need VONEER to process the upload versus an existing direct-to-bucket pipeline?
- Do buyers prefer own-bucket output enough to accept bucket credential configuration and their own CDN/playback setup?
- What are actual queue and transcode times on current infrastructure for representative videos?
- Is per-minute credit pricing clear and attractive after adding R2/S3 storage and delivery costs?
- Which failure mode is most common in early trials, and can the current worker recover cleanly?
- Which security/retention evidence does a small LMS require before using instructor content?

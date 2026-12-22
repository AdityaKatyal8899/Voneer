# VONEER Customer Segments

**Initial prioritisation · 15 December 2026**

## Segment ranking

| Rank | Segment | Observable qualification signals | Likely workflow and alternatives | Why it could fit | Main disqualifiers / questions |
|---:|---|---|---|---|---|
| 1 | Small LMS / EdTech platform | Instructor/course upload UI, video lesson library, self-managed S3/R2 or developer docs mentioning HLS | Instructor uploads → encode HLS/ABR → store in owned bucket → serve inside LMS. Alternatives: FFmpeg worker, MediaConvert, Mux, Bunny/Cloudflare Stream | Clear output format; storage ownership may be an explicit preference; founder/engineering team may be reachable | Are videos already hosted/encoded by an incumbent? Is per-upload volume too high or too low? Do they need access-control/DRM, captions, or playback guarantees VONEER lacks? |
| 2 | Small video SaaS with user uploads | Product allows customers to upload video; docs mention export, playback, HLS, or an existing bucket | User upload → process into app-specific renditions → return/store asset. Alternatives: Cloudinary, api.video, Mux, in-house FFmpeg | They already have a video feature and can explain concrete workload and cost | Many need broader transforms, moderation, live, global delivery, lifecycle, or APIs beyond VONEER’s current scope |
| 3 | Small OTT / niche streaming business | On-demand catalog, subscription or pay-per-view, HLS playback, public engineering evidence | Ingest content → ABR packaging → encrypted/authenticated playback + CDN | Existing storage and output control may matter | Often needs stronger DRM, SLA, origin protection, analytics, live, and scale; do not imply AES-128 is DRM |
| 4 | Developer-focused video platform | Public API/docs, customer uploads, signed access, SDKs | API ingest and async jobs → customer app integrates results | Developer experience and predictable integration are central | VONEER currently appears as a web product, not a production-grade public API/SLA offering; API-first promises need evidence |
| 5 | UGC business | Creator/user video submission, clips or media pipeline | Validate and normalize untrusted media, then deliver to app | Could value delegated processing | Security, abuse, content moderation, throughput, and cost requirements may exceed current product readiness |

## Recommended first customer profile

Start with **small LMS/EdTech teams (roughly founder-led or small engineering teams) that already accept instructor/course video uploads and already use S3 or R2**. Treat company size as a discovery filter, not a firm employee-count rule. India and international markets are both in scope; use the same workflow evidence standard in each.

Strong-fit prospect should satisfy all four:

1. A live product accepts video uploads or has an active video ingestion feature in public documentation.
2. There is evidence they already use or can use their own object storage.
3. HLS/ABR or browser playback is part of the workflow, rather than only downloadable MP4 export.
4. A founder/engineer can discuss the current processing path and test one representative file.

Weak fit: a course business that only publishes videos through YouTube/Vimeo; a company with a video landing page but no upload pipeline; or an enterprise that requires contractual SLAs, enterprise DRM, 24/7 support, or high-throughput batch processing before VONEER can demonstrate those capabilities.

## Prospect research checklist

Record the URL and evidence snippet for each point. Mark unknowns as unknown instead of inferring them.

| Field | What to capture |
|---|---|
| Company / product | Exact public company and product name; country/market if publicly stated |
| Upload proof | Page, docs, demo, or help center showing instructor/customer video upload |
| Playback proof | HLS, adaptive streaming, video library, or player evidence |
| Storage proof | Public docs naming S3, R2, object storage, or self-hosted storage; do not infer provider from a CDN URL |
| Existing pipeline | Explicitly documented FFmpeg, MediaConvert, Mux, Cloudinary, etc.; otherwise record unknown |
| Decision-maker | Public founder/engineering contact channel only; never guess email addresses |
| Hypothesis | One plausible workflow problem, clearly labelled as a question to ask |
| Outreach state | Not contacted / contacted / replied / follow-up due / declined / opted out |

## Geographic approach

- **India:** prioritise companies with a reachable founder or engineering lead and a documented LMS/video upload flow. Ask about their actual cloud vendor, storage and processing bills; do not assume India means AWS credits, low budgets, or any particular hosting provider.
- **International:** use the same workflow signals and inspect technical docs first. Include smaller LMS/video SaaS firms rather than chasing large OTT incumbents with procurement and SLA demands.
- Compare prospect interview notes by segment and workflow, not by anecdotal country stereotypes.

## Discovery success criterion

After 10–15 qualified conversations, advance a segment only if several independent teams describe the same current workflow and painful step, can share a sample job or representative settings, and agree to test VONEER. A polite “interesting” or a free-credit signup is not validation. Evidence of repeated use and willingness to pay is stronger.

# Customer Pain Points and Evidence

## Evidence standard

This file separates documented product needs and anecdotal developer reports from assumptions about VONEER’s target buyers. Community threads are signals for interview questions, not representative survey data or proof of demand.

## Pain map

| Pain / job | Evidence | Who may feel it | VONEER relevance today | Validation question |
|---|---|---|---|---|
| Operating a video pipeline has many failure points | Developers discussing AWS video workflows describe orchestration, handling failed files/jobs, cloud costs, and the work of maintaining a pipeline. [AWS workflow discussion](https://www.reddit.com/r/aws/comments/10kfwba/) · [Pipeline architecture discussion](https://www.reddit.com/r/aws/comments/lsjuac/) | Small teams whose app accepts video | Single-file queue/worker workflow can take over some FFmpeg and job-handling work | “Walk me through your last failed upload or transcode. What did your team have to do?” |
| Cost is hard to compare and predict | Official alternatives bill different dimensions: Mux storage/delivery minutes, AWS output minutes with multipliers, Cloudflare Stream stored/delivered minutes, Bunny storage and traffic. [Mux](https://www.mux.com/pricing) · [AWS](https://aws.amazon.com/mediaconvert/pricing/) · [Cloudflare](https://developers.cloudflare.com/stream/pricing/) · [Bunny](https://bunny.net/pricing/stream/) | Small services with irregular volume or an existing bucket/CDN | One-time credits and modular options could make processing spend legible; they do not remove storage/CDN costs | “What was the last month’s total video cost, including storage, CDN, and engineering time? Which line item surprises you?” |
| Want control over where finished assets live | VONEER’s customer-bucket design addresses this directly; public competitor docs show many alternatives bundle storage and delivery. This is positioning evidence, not demonstrated demand. | Products with an existing object store, data boundaries, or established playback stack | Core differentiation candidate: S3/R2 output | “Do you need outputs to remain in your bucket? What breaks if a provider stores them?” |
| FFmpeg configuration and media edge cases consume engineering time | A developer conversation in India mentions codec/format surprises and pipeline/streaming concerns, while another describes the operational burden of custom video processing. [Developers India discussion](https://www.reddit.com/r/developersIndia/comments/1pc4zgz/) · [r/SaaS discussion](https://www.reddit.com/r/SaaS/comments/1pzpejf/) | LMS/video SaaS engineers | VONEER currently exposes a narrow 720p HLS/ABR/audio/encryption workflow | “Which input formats fail today? What options must be controllable? How do you test the output?” |
| Managed solutions are easier but can impose a bundled architecture | Official managed products include storage and playback; AWS instead integrates with S3 and expects workflow configuration. | Teams choosing between convenience and keeping their storage | VONEER sits between a raw tool and fully managed video service | “What parts of Mux/Cloudinary/Bunny do you actually use, and what parts do you wish you could keep?” |
| Large uploads and reliability need robust transport and recovery | AWS documents multipart upload and separate job tracking; these are signs of engineering requirements, not measured VONEER defects. [S3 multipart upload](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-upload-object.html) · [MediaConvert job tracking](https://docs.aws.amazon.com/mediaconvert/latest/ug/getting-started.html) | Users sending large or unreliable uploads | Current browser upload goes through the API server and staging, with configured size cap | “How large are typical and worst-case videos? Do users upload from unreliable mobile or international networks?” |
| Output access control is separate from encryption | AES-128 segment encryption is not equivalent to DRM; secure playback requires access-controlled key delivery and an authorization design. | Paid course and OTT platforms | VONEER can generate encrypted HLS, but customer must gate keys and control access | “How do you authorize a viewer and protect keys today? Is AES-128 enough for your content policy?” |

## Current product pain risks to validate internally

These are repository observations, not customer complaints:

- **Job reliability:** no visibly implemented retry/lease/heartbeat or stuck-job reaper is evident in the worker path inspected. Worker claims should be reviewed to confirm claim state transitions and recovery under process death.
- **Staging cleanup:** input directory cleanup occurs when the worker reports completion. A host/worker crash may leave staging behind; ZIP files have a 24-hour TTL but stale source directories do not show an equivalent startup sweep.
- **Upload architecture:** source is uploaded through the API and then downloaded by the worker, adding a server-side transfer and disk dependency. Large uploads and concurrency could stress a small instance.
- **Customer credentials:** destination access/secret values are encrypted at rest via Fernet and returned to the worker for upload. Explain scope and key management; test least privilege and deletion/change behavior.
- **URL feature mismatch:** the UI offers “paste a video URL,” but job submission requires a local file. Remove/implement this before promoting URL-based ingestion.
- **Payments:** pricing UI indicates paid packs are opening soon, despite payment-related backend code in the working tree. Confirm live checkout, webhook signature verification, idempotency, refund/chargeback handling, and support before making revenue claims.
- **Product scope:** no live transcoding, batch, scheduler, customer-facing API docs, published SLA, or audited security certification is evidenced in the inspected code. Do not promise them.

## Pain hypotheses with priority

| Hypothesis | Priority | Reason |
|---|---:|---|
| “We have our own bucket and need HLS without maintaining FFmpeg workers.” | High | Directly matches product architecture; customer evidence still needed. |
| “We need video hosting and a player/CDN; processing alone is not enough.” | High | Managed alternatives bundle these, likely a common disqualifier. |
| “Current platform costs too much for low or irregular use.” | Medium-high | Plausible, but total cost includes storage and delivery; ask for actual bills. |
| “We need scheduled/batch processing immediately.” | Low until proved | The product is currently a single-file workflow and user sees no need to build scheduling as a foundation. Measure repeat volume first. |
| “AES-128 is sufficient protection for paid courses.” | Must not assume | Need to learn authorization/DRM requirements and explain the technical boundary accurately. |

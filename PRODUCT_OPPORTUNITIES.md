# Product Opportunities for VONEER

Prioritised from code inspection and public market evidence. No product code has been changed as part of this research.

| Priority | Opportunity | Problem / segment | Evidence | Complexity | Cost / operations effect | Timing |
|---:|---|---|---|---|---|---|
| P0 | Define and enforce job lifecycle, cleanup, and recovery | Stuck jobs and abandoned source files are operational and trust risks for every customer | Current completion path deletes staged input, but no orphan cleanup/recovery is evident; managed alternatives publish job tracking and their own lifecycle | Medium | Low feature spend; may reduce disk pressure and support incidents; needs tests/monitoring | Before scaling paid use or making absolute retention claims |
| P0 | Align product copy with verified behavior | URL input, “zero retention,” “0 KB kept,” checkout state, output terms can over-promise | Workbench URL control does not populate the submitted file; ZIP stays up to 24 hours; cleanup follows completion | Low | Minimal infrastructure cost; reduces support and trust risk | Now |
| P0 | Instrument real processing and failure metrics | Customers need reliable turnaround and useful failure explanations | No public performance evidence; worker sends progress but no customer-facing operational report was identified | Low-medium | Small storage/observability cost; provides workload data to set limits and pricing | Now, before speed or reliability promises |
| P1 | Better job error taxonomy and actionable next steps | Developers need to distinguish invalid input, encoding failure, bucket permissions, and playback CORS | Current worker reports exception text and frontend displays job error; setup guide covers basic bucket CORS/IAM | Medium | Modest implementation; could cut onboarding/support time | After initial pilot feedback |
| P1 | Direct/resumable upload to customer-owned staging or object store | API-staged upload adds transfer, disk and retry bottlenecks for bigger videos | Current path stages source on API then worker downloads it; AWS documents multipart upload for large objects | Medium-high | Could reduce API bandwidth/disk pressure but adds signed-upload security and cleanup complexity | Build only if pilots show upload bottleneck |
| P1 | Credential safety and access review | Customers may resist giving a service bucket credentials | Current credential encryption exists; setup guide recommends scoped bucket access | Medium | Key rotation, scoped paths, redaction and auditing add operational work | Before larger/regulated customers; interview early |
| P1 | Publish a concise API/worker integration reference | Developer-led users need reproducible automation | Backend has endpoints, but no public API reference/OpenAPI guide surfaced in the repo review | Medium | Docs low running cost; support burden may rise if API is unstable | Once endpoint contract and auth are stable |
| P2 | URL ingestion | Current workbench hints at it but does not submit a URL as a source | Code-path mismatch is verified | Medium | Remote fetch raises SSRF, size, auth, and download reliability concerns | Either remove UI hint now or validate demand and design secure fetch later |
| P2 | Batch or scheduling | Could serve libraries or periodic imports | No evidence yet that first segment requires it; user has stated scheduler/batch are not foundation requirements | High | Queue/worker capacity, fairness, retries, customer state, monitoring | Wait for repeated pilot requests and measured volume |
| P2 | More output formats/resolutions and captions | Some products need more than current 720p HLS and selected audio | Competitors support broader output sets, but no VONEER demand evidence | Medium-high | More CPU, storage in customer bucket, and QA matrix | Wait for specific qualified use cases |

## Recommended near-term sequence

1. **Audit the live product path:** upload, job state changes, credit hold/refund, direct S3/R2 output, ZIP expiry, worker crash behavior, and deletion. Ensure text describes successful and failed paths accurately.
2. **Measure representative jobs:** duration, input/output bytes, queue delay, transcode time, upload time, CPU/RAM peak, failures by class, and cleanup completion. Record the hardware/codec/settings; do not generalize from a single instance.
3. **Run a small guided pilot:** select a real LMS/video SaaS team with an existing bucket; agree on one real source file, output, expected processing window, and success criteria. Do not ask them to give broad administrative credentials.
4. **Use pilot evidence to decide whether upload reliability, worker recovery, API docs, or output options come next.**

## Ideas not justified as foundation work yet

Batch, recurring schedules, multi-region workers, GPU fleet, DRM, live streaming, hosted playback delivery, and a large output-format matrix may be useful for some buyers. Current evidence does not justify building these before confirming a reachable repeat-use segment and its required job volume.

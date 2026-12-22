# VONEER Customer Discovery

## Goal

Find out how small LMS/EdTech and video SaaS teams process user- or instructor-uploaded video today, whether keeping outputs in their own S3/R2 bucket matters, what breaks or costs time/money, and whether they will test VONEER on a real workflow.

This is research and a draft process. No outreach has been sent.

## 30-minute discovery conversation

### Opening (2 minutes)

“I’m researching how small teams handle uploaded course/product videos. I’m trying to understand your current workflow, not sell you a specific architecture. Could you walk me through the last video that went from upload to playback?”

### Workflow questions (10 minutes)

1. Who uploads videos, and where does the upload begin?
2. What happens to the file after upload? Which service or process transcodes it?
3. What outputs do you need (HLS/ABR, MP4, audio/languages, captions, thumbnails)?
4. Where do originals and processed assets live? Who controls that bucket/account?
5. How is playback delivered and access-controlled?
6. What does your team maintain directly? Who gets paged when a job fails?

### Pain and cost questions (8 minutes)

7. Tell me about the last failed or slow job. What caused it, and what was the impact?
8. What is the most manual/repetitive step today?
9. How many source minutes or files do you process in a typical month, and how variable is that?
10. How do you estimate the total monthly cost across processing, storage, delivery, and engineering time?
11. What would make you switch or add a processor? What would block a pilot (security, credentials, reliability, formats, procurement)?
12. Have you recently evaluated or replaced Mux, MediaConvert, Cloudinary, Bunny, api.video, or a custom worker? What drove the decision?

### Close with an evidence-based test (5 minutes)

“Would it be useful to try one representative file through a beta and compare the output and workflow with your current path? What file, output, timing, and acceptance checks would make that a fair test?”

Do not lead with VONEER’s feature list; do not assume there is a pain. If they agree, use a scoped test bucket, non-sensitive sample file where possible, and a written retention/credential explanation.

## Qualification scorecard

Score 0 = no evidence, 1 = partial, 2 = clear evidence. Keep notes and links.

| Criterion | Score |
|---|---:|
| Product actually accepts instructor/customer video | 0–2 |
| Team needs HLS or adaptive playback | 0–2 |
| Team owns/controls S3/R2 or similar object storage | 0–2 |
| Current workflow has a specific cost, reliability, or maintenance pain | 0–2 |
| Decision-maker/technical owner is reachable | 0–2 |
| Team is willing to test one real workflow and share results | 0–2 |

Prioritise 8–12; ask one more question at 5–7; do not spend personalised outreach time below 5 unless learning value is unusually high. This scorecard is a working hypothesis, not a validated predictor.

## Outreach rules and draft

- Use a real, cited observation from the company’s public product/docs in the first sentence.
- Reach out through a public founder/engineering channel; never infer or invent an email.
- Offer a free beta test only if the terms and current free allowance are accurate.
- Avoid “we can save you money” until you compare the prospect’s actual workflow.
- Track replies, follow-up, decline and opt-out; never contact opted-out people again.
- Do not send automatically; user approval and manual review are required for every message.

**Draft (personalise only after evidence is collected):**

> Hi [name] — I noticed [specific public evidence of video uploads/playback] in [product/docs]. I’m building VONEER, a small HLS transcoding workbench that can send output to a team’s own S3/R2 bucket. I’m speaking with LMS/video product teams to understand how they currently handle processing and where it gets difficult. Would you be open to a short workflow conversation? If useful, we can also test one representative file in the free beta. No worries if this isn’t relevant.

## Experiment log template

| Date | Segment | Source evidence URL | Interview / test | Current workflow | Pain in customer’s words | Current alternative | Workload | Blocker | Next action / owner | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|

Keep customer quotes attributed only with their permission. Store confidential workflow details privately and do not include credentials, source videos, or private customer data in public reports.

# Video Review Workflow

## Overview

The video review system implements a flexible multi-stage approval workflow that supports AI, Team, and Brand review stages. The system can be configured per campaign to enable any combination of these stages, creating a customizable review pipeline.

## Key Concepts

### Two Video Types

The system distinguishes between two types of videos:

1. **`creatorVideoVersion`** (Video Projects) - Pre-publish videos that creators submit for review before posting to social media
2. **`contractVideos`** (Published Videos) - Videos that have already been posted to social platforms and are being tracked

Both types use the same review workflow, but have slightly different status values and behaviors.

### Review Stages

Three review stages can be enabled per campaign:

- **AI Review** (`ai`) - Automated review by AI service
- **Team Review** (`team`) - Review by CreatorGrid team members
- **Brand Review** (`brand`) - Final review by the app founder/brand

Stages are processed in order: AI → Team → Brand (if enabled).

## Status System

### Status Values

#### For Video Projects (`creatorVideoVersion`):

- `draft` - Creator is working on the video
- `ai_reviewing` - AI is reviewing the video
- `ai_approved` - AI approved, moving to next stage
- `ai_rejected` - AI rejected the video
- `team_reviewing` - Team is reviewing
- `team_rejected` - Team rejected
- `brand_reviewing` - Brand/founder is reviewing
- `approved` - Final approval, ready to publish
- `rejected` - Final rejection

#### For Published Videos (`contractVideos`):

- `ai_reviewing` - AI is reviewing
- `ai_approved` - AI approved
- `ai_rejected` - AI rejected
- `team_reviewing` - Team is reviewing
- `team_rejected` - Team rejected
- `brand_reviewing` - Brand is reviewing
- `approved` - Approved (counts toward earnings)
- `rejected` - Rejected (doesn't count toward earnings)

**Note**: Published videos don't have a `draft` status and don't use `brand_rejected` (just `rejected`).

## State Transition Logic

### Determining First Review Stage

```typescript
// From convex/videoApprovalHelpers.ts
export function getFirstReviewStage(
  campaign: Doc<"campaigns">,
): ReviewStage | "none" {
  if (campaign.aiReviewRequired) return "ai";
  if (campaign.teamVideoReviewRequired) return "team";
  if (campaign.manualVideoReviewRequired) return "brand";
  return "none";
}
```

The first enabled stage is determined by priority: AI → Team → Brand. If none are enabled, videos are auto-approved.

### Approval Flow

When a video is approved at a stage, it moves to the next enabled stage:

```typescript
// From convex/videoApprovalHelpers.ts
export function calculateNextStatusAfterApproval(
  currentStage: ReviewStage,
  campaign: Doc<"campaigns">,
  isVideoProject: boolean,
): VideoStatus | VideoVersionStatus {
  const nextStage = getNextReviewStage(currentStage, campaign);

  if (isVideoProject) {
    if (nextStage === "final") {
      return "approved" as VideoVersionStatus;
    }
    return getVideoVersionStatus(nextStage, "reviewing");
  } else {
    if (nextStage === "final") {
      return "approved" as VideoStatus;
    }
    return getContractVideoStatus(nextStage, "reviewing");
  }
}
```

**Example Flow** (AI + Team + Brand enabled):

1. Creator submits → `ai_reviewing`
2. AI approves → `team_reviewing`
3. Team approves → `brand_reviewing`
4. Brand approves → `approved`

### Rejection Flow

When rejected, videos get a stage-specific rejection status:

```typescript
// From convex/videoApprovalHelpers.ts
export function calculateStatusAfterRejection(
  currentStage: ReviewStage,
  isVideoProject: boolean,
): VideoStatus | VideoVersionStatus {
  if (isVideoProject) {
    return `${currentStage}_rejected` as VideoVersionStatus;
  } else {
    // For contractVideos: brand doesn't have brand_rejected, just "rejected"
    if (currentStage === "brand") {
      return "rejected";
    }
    return `${currentStage}_rejected` as VideoStatus;
  }
}
```

**Important**: Rejected videos can be contested by creators, which moves them back into review.

## Key Functions

### Submitting for Review

```typescript
// From convex/videoReview.ts
export const submitVideoForReview = mutation({
  handler: async (ctx, args) => {
    // Determine first review stage based on campaign settings
    const firstStage = getFirstReviewStage(campaign);

    let newStatus: string;
    if (firstStage === "none") {
      newStatus = "approved"; // No review required
    } else {
      newStatus = getVideoVersionStatus(firstStage, "reviewing");
    }

    await ctx.db.patch(args.versionId, { status: newStatus });
  },
});
```

### Approving a Video

```typescript
// From convex/videoReview.ts
export const approveContractVideo = mutation({
  args: {
    videoId: v.id("contractVideos"),
    stage: v.union(v.literal("ai"), v.literal("team"), v.literal("brand")),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Calculate next status after approval
    const nextStatus = calculateNextStatusAfterApproval(
      args.stage,
      campaign,
      false, // isVideoProject = false for contractVideos
    );

    await ctx.db.patch(args.videoId, { status: nextStatus });

    // Add discussion entry for audit trail
    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.videoId,
      author: userId,
      authorType: getAuthorTypeForStage(args.stage),
      message: args.message || defaultMessages[authorType],
      action: "approved",
    });
  },
});
```

### Rejecting a Video

```typescript
// From convex/videoReview.ts
export const rejectContractVideo = mutation({
  handler: async (ctx, args) => {
    const rejectedStatus = calculateStatusAfterRejection(args.stage, false);

    await ctx.db.patch(args.videoId, { status: rejectedStatus });

    // Add discussion entry with rejection reason
    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.videoId,
      author: userId,
      authorType: getAuthorTypeForStage(args.stage),
      message: args.message,
      action: "rejected",
    });
  },
});
```

## AI Review Integration

AI review is handled via internal mutations that are called by an external AI service:

```typescript
// From convex/videoReview.ts
export const aiReviewVideoVersion = internalMutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    approved: v.boolean(),
    feedback: v.string(),
    timestampFeedback: v.optional(v.array(...)),
  },
  handler: async (ctx, args) => {
    // Add AI feedback as comments
    await ctx.db.insert("creatorVideoComments", {
      versionId: args.versionId,
      author: systemUserId,
      message: args.feedback,
      timestampRange: { start: 0 },
    });

    // Update status based on AI decision
    let newStatus: string;
    if (args.approved) {
      newStatus = calculateNextStatusAfterApproval("ai", campaign, true);
    } else {
      newStatus = calculateStatusAfterRejection("ai", true);
    }

    await ctx.db.patch(args.versionId, { status: newStatus });
  }
});
```

**Note**: The AI service must call these internal mutations. The system creates a "system@creatorgrid.io" user for AI-generated content.

## Discussion System

The `contractVideoDiscussions` table replaces the old single-text rejection fields (`rejectionReason`, `contestReason`, `manualReviewReason`). This enables:

- Threaded discussions with replies
- Multiple feedback messages per video
- Attachments (files, images)
- Action tracking (approved, rejected, requested_revision, contested, comment)

```typescript
// From convex/schema.ts
contractVideoDiscussions: defineTable({
  contractVideoId: v.id("contractVideos"),
  author: v.id("users"),
  authorType: v.union(
    v.literal("creator"),
    v.literal("brand"),
    v.literal("team"),
    v.literal("ai"),
  ),
  message: v.string(),
  attachments: v.optional(v.array(...)),
  replyTo: v.optional(v.id("contractVideoDiscussions")),
  action: v.optional(v.union(
    v.literal("rejected"),
    v.literal("approved"),
    v.literal("requested_revision"),
    v.literal("contested"),
    v.literal("comment"),
  )),
})
```

## Contest Workflow

Creators can contest rejections, which moves the video back into review:

```typescript
// From convex/videoReview.ts
export const contestVideoRejection = mutation({
  handler: async (ctx, args) => {
    // When contesting, send to appropriate review stage
    const newStatus =
      (video.status === "ai_rejected" || video.status === "team_rejected") &&
      campaign.teamVideoReviewRequired
        ? "team_reviewing"
        : "brand_reviewing";

    await ctx.db.patch(args.contractVideoId, { status: newStatus });

    // Add discussion entry
    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.contractVideoId,
      author: userId,
      authorType: "creator",
      message: args.message,
      action: "contested",
    });
  },
});
```

**Contest Logic**:

- If contesting `ai_rejected` or `team_rejected` AND team review is enabled → goes to `team_reviewing`
- Otherwise → goes to `brand_reviewing` (final decision)

## Campaign Configuration

Review stages are configured per campaign:

```typescript
// From convex/schema.ts
campaigns: defineTable({
  aiReviewRequired: v.optional(v.boolean()),
  teamVideoReviewRequired: v.optional(v.boolean()),
  manualVideoReviewRequired: v.optional(v.boolean()),
  allowCreatorsToPostDirectlyToSocials: v.optional(v.boolean()),
});
```

**Important**: If `allowCreatorsToPostDirectlyToSocials` is `true`, creators can post without submitting video projects. Otherwise, video projects are required before posting.

## Video Projects vs Direct Posting

The system supports two workflows:

1. **Video Projects Required** (`allowCreatorsToPostDirectlyToSocials !== true`):

   - Creator creates a video project (`creatorVideoProject`)
   - Creator uploads video versions (`creatorVideoVersion`)
   - Versions go through review workflow
   - Once approved, creator can publish to social media
   - Published video becomes a `contractVideo`

2. **Direct Posting Allowed** (`allowCreatorsToPostDirectlyToSocials === true`):
   - Creator posts directly to social media
   - Video URL is added to system
   - Video goes through review workflow as a `contractVideo`
   - Review happens on the published video

## Key Files

- `convex/videoReview.ts` - Main review mutations and AI integration
- `convex/videoApprovalHelpers.ts` - State transition logic and utilities
- `convex/schema.ts` - Status type definitions and discussion table schema

## Common Patterns

### Checking Current Review Stage

```typescript
import { getCurrentStageFromStatus } from "./videoApprovalHelpers";

const currentStage = getCurrentStageFromStatus(video.status);
// Returns: "ai" | "team" | "brand" | null
```

### Checking if Review is Complete

```typescript
import { isFinalStatus } from "./videoApprovalHelpers";

if (isFinalStatus(video.status)) {
  // Video is either "approved" or "rejected"
}
```

### Getting Human-Readable Status

```typescript
import { getStatusLabel } from "./videoApprovalHelpers";

const label = getStatusLabel(video.status);
// Returns: "AI Reviewing", "Team Rejected", "Approved", etc.
```

## Edge Cases

1. **No Review Required**: If no stages are enabled, videos are auto-approved to `approved` status
2. **Partial Stage Configuration**: Stages can be enabled independently (e.g., only Brand review)
3. **Status Migration**: Old statuses like `needs_manual_review` are migrated to `brand_reviewing`
4. **Rejected Videos**: Can be contested, which moves them back into review workflow
5. **Video Projects**: Rejected projects can be re-uploaded as new versions (status goes back to `draft`)

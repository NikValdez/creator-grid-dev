/**
 * Video Review Mutations
 *
 * Handles the new multi-stage video approval workflow.
 * Supports AI, Team, and Brand review stages.
 */

import {
  calculateNextStatusAfterApproval,
  calculateStatusAfterRejection,
  getAuthorTypeForStage,
  getFirstReviewStage,
  getVideoVersionStatus,
} from "./videoApprovalHelpers";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

/**
 * Get or create a system user for AI-generated content
 */
export const getOrCreateSystemUser = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Try to find existing system user
    const systemUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "system@creatorgrid.io"))
      .first();

    if (systemUser) {
      return systemUser._id;
    }

    // If no system user exists, we need to return null and handle this case
    // The calling code should create one if needed
    return null;
  },
});

/**
 * Create a system user (internal mutation)
 */
export const createSystemUser = internalMutation({
  args: {},
  handler: async (ctx) => {
    // Check if system user already exists
    const existing = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", "system@creatorgrid.io"))
      .first();

    if (existing) {
      return existing._id;
    }

    // Create system user
    const systemUserId = await ctx.db.insert("users", {
      email: "system@creatorgrid.io",
      name: "AI Review System",
      image: undefined,
    });

    return systemUserId;
  },
});

/**
 * Approve a published video at a specific review stage
 */
export const approveContractVideo = mutation({
  args: {
    videoId: v.id("contractVideos"),
    stage: v.union(v.literal("ai"), v.literal("team"), v.literal("brand")),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");

    const contract = await ctx.db.get(video.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // Calculate next status
    const nextStatus = calculateNextStatusAfterApproval(
      args.stage,
      campaign,
      false,
    );

    // Update video status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.videoId, { status: nextStatus as any });

    // Always add discussion entry for audit trail (even without custom message)
    const authorType = getAuthorTypeForStage(args.stage);
    const defaultMessages = {
      ai: "✅ AI Review: Video approved by AI review system",
      team: "✅ Team Review: Video approved by team member",
      brand: "✅ Brand Review: Video approved",
    };

    const message = args.message || defaultMessages[authorType];

    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.videoId,
      author: userId,
      authorType,
      message,
      action: "approved",
    });

    // TODO: Send notification to creator

    return { newStatus: nextStatus };
  },
});

/**
 * Reject a published video at a specific review stage
 */
export const rejectContractVideo = mutation({
  args: {
    videoId: v.id("contractVideos"),
    stage: v.union(v.literal("ai"), v.literal("team"), v.literal("brand")),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");

    // Calculate rejected status
    const rejectedStatus = calculateStatusAfterRejection(args.stage, false);

    // Update video status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.videoId, { status: rejectedStatus as any });

    // Add discussion entry
    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.videoId,
      author: userId,
      authorType: getAuthorTypeForStage(args.stage),
      message: args.message,
      action: "rejected",
    });

    // TODO: Send notification to creator

    return { newStatus: rejectedStatus };
  },
});

/**
 * Approve a video project/version at a specific review stage
 */
export const approveVideoVersion = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    stage: v.union(v.literal("ai"), v.literal("team"), v.literal("brand")),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const version = await ctx.db.get(args.versionId);
    if (!version) throw new Error("Video version not found");

    const project = await ctx.db.get(version.projectId);
    if (!project) throw new Error("Video project not found");

    const contract = await ctx.db.get(project.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // Calculate next status
    const nextStatus = calculateNextStatusAfterApproval(
      args.stage,
      campaign,
      true,
    );

    // Update version status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.versionId, { status: nextStatus as any });

    // Add comment if message provided
    if (args.message) {
      await ctx.db.insert("creatorVideoComments", {
        versionId: args.versionId,
        author: userId,
        message: args.message,
        timestampRange: { start: 0 },
      });
    }

    // TODO: Send notification to creator

    return { newStatus: nextStatus };
  },
});

/**
 * Reject a video project/version at a specific review stage
 */
export const rejectVideoVersion = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    stage: v.union(v.literal("ai"), v.literal("team"), v.literal("brand")),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const version = await ctx.db.get(args.versionId);
    if (!version) throw new Error("Video version not found");

    // Calculate rejected status
    const rejectedStatus = calculateStatusAfterRejection(args.stage, true);

    // Update version status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.versionId, { status: rejectedStatus as any });

    // Add comment
    await ctx.db.insert("creatorVideoComments", {
      versionId: args.versionId,
      author: userId,
      message: args.message,
      timestampRange: { start: 0 },
    });

    // TODO: Send notification to creator

    return { newStatus: rejectedStatus };
  },
});

/**
 * Request revisions on a video project
 */
export const requestVideoRevision = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const version = await ctx.db.get(args.versionId);
    if (!version) throw new Error("Video version not found");

    // Update status to rejected (founder or team depending on who is rejecting)
    await ctx.db.patch(args.versionId, { status: "rejected" });

    // Add comment
    await ctx.db.insert("creatorVideoComments", {
      versionId: args.versionId,
      author: userId,
      message: args.message,
      timestampRange: { start: 0 },
    });

    // TODO: Send notification to creator

    return { success: true };
  },
});

/**
 * Add a discussion message to a published video
 */
export const addVideoDiscussion = mutation({
  args: {
    contractVideoId: v.id("contractVideos"),
    message: v.string(),
    action: v.optional(
      v.union(
        v.literal("rejected"),
        v.literal("approved"),
        v.literal("requested_revision"),
        v.literal("contested"),
        v.literal("comment"),
      ),
    ),
    replyTo: v.optional(v.id("contractVideoDiscussions")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const video = await ctx.db.get(args.contractVideoId);
    if (!video) throw new Error("Video not found");

    // Determine author type (simplified - you may want more sophisticated logic)
    const contract = await ctx.db.get(video.contractId);
    if (!contract) throw new Error("Contract not found");

    const creator = await ctx.db.get(contract.creatorId);
    const isCreator = creator?.userId === userId;

    const authorType = isCreator ? "creator" : "brand";

    // Insert discussion
    const discussionId = await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.contractVideoId,
      author: userId,
      authorType,
      message: args.message,
      action: args.action,
      replyTo: args.replyTo,
    });

    return { discussionId };
  },
});

/**
 * Contest a video rejection
 */
export const contestVideoRejection = mutation({
  args: {
    contractVideoId: v.id("contractVideos"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const video = await ctx.db.get(args.contractVideoId);
    if (!video) throw new Error("Video not found");

    const contract = await ctx.db.get(video.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // When a creator contests, send to appropriate review stage based on rejection type
    // Only go to team_reviewing if contesting ai_rejected or team_rejected AND teamVideoReviewRequired is enabled
    // Otherwise go to brand_reviewing
    const newStatus =
      (video.status === "ai_rejected" || video.status === "team_rejected") &&
      campaign.teamVideoReviewRequired
        ? "team_reviewing"
        : "brand_reviewing";

    // Update video status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.contractVideoId, { status: newStatus as any });

    // Add discussion with contested action
    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.contractVideoId,
      author: userId,
      authorType: "creator",
      message: args.message,
      action: "contested",
    });

    // TODO: Send notification to founder/team

    return { success: true, newStatus };
  },
});

/**
 * Get all discussions for a contract video
 */
export const getVideoDiscussions = query({
  args: {
    contractVideoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Unauthenticated");

    const discussions = await ctx.db
      .query("contractVideoDiscussions")
      .withIndex("by_contract_video", (q) =>
        q.eq("contractVideoId", args.contractVideoId),
      )
      .order("asc") // Show oldest first (chronological order)
      .collect();

    // Fetch author details for each discussion
    const discussionsWithAuthors = await Promise.all(
      discussions.map(async (discussion) => {
        const author = await ctx.db.get(discussion.author);
        return {
          ...discussion,
          authorName: author?.name || "Unknown",
          authorImage: author?.image,
        };
      }),
    );

    return discussionsWithAuthors;
  },
});

/**
 * Submit a video version for review
 */
export const submitVideoForReview = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const version = await ctx.db.get(args.versionId);
    if (!version) throw new Error("Video version not found");

    const project = await ctx.db.get(version.projectId);
    if (!project) throw new Error("Video project not found");

    const contract = await ctx.db.get(project.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // Determine first review stage
    const firstStage = getFirstReviewStage(campaign);

    let newStatus: string;
    if (firstStage === "none") {
      // No review required, approve immediately
      newStatus = "approved";
    } else {
      // Move to first review stage
      newStatus = getVideoVersionStatus(firstStage, "reviewing") as string;
    }

    // Update status
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.versionId, { status: newStatus as any });

    // TODO: Send notification to reviewers if applicable

    return { newStatus };
  },
});

/**
 * AI Review mutation (internal - called by AI service)
 */
export const aiReviewVideoVersion = internalMutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    approved: v.boolean(),
    feedback: v.string(),
    timestampFeedback: v.optional(
      v.array(
        v.object({
          start: v.number(),
          end: v.optional(v.number()),
          comment: v.string(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const version = await ctx.db.get(args.versionId);
    if (!version) throw new Error("Video version not found");

    const project = await ctx.db.get(version.projectId);
    if (!project) throw new Error("Video project not found");

    const contract = await ctx.db.get(project.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // Get or create system user for AI comments
    let systemUserId = await ctx.runQuery(
      internal.videoReview.getOrCreateSystemUser,
      {},
    );

    // If system user doesn't exist, create it
    if (!systemUserId) {
      systemUserId = await ctx.runMutation(
        internal.videoReview.createSystemUser,
        {},
      );
    }

    // Main feedback comment
    await ctx.db.insert("creatorVideoComments", {
      versionId: args.versionId,
      author: systemUserId,
      message: args.feedback,
      timestampRange: { start: 0 },
    });

    // Timestamp-specific feedback
    if (args.timestampFeedback) {
      for (const feedback of args.timestampFeedback) {
        await ctx.db.insert("creatorVideoComments", {
          versionId: args.versionId,
          author: systemUserId,
          message: feedback.comment,
          timestampRange: {
            start: feedback.start,
            end: feedback.end,
          },
        });
      }
    }

    // Update status based on AI decision
    let newStatus: string;
    if (args.approved) {
      newStatus = calculateNextStatusAfterApproval(
        "ai",
        campaign,
        true,
      ) as string;
    } else {
      newStatus = calculateStatusAfterRejection("ai", true) as string;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.versionId, { status: newStatus as any });

    return { newStatus };
  },
});

/**
 * AI Review for published video (internal - called by AI service)
 */
export const aiReviewContractVideo = internalMutation({
  args: {
    videoId: v.id("contractVideos"),
    approved: v.boolean(),
    feedback: v.string(),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");

    const contract = await ctx.db.get(video.contractId);
    if (!contract) throw new Error("Contract not found");

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) throw new Error("Campaign not found");

    // Get or create system user for AI comments
    let systemUserId = await ctx.runQuery(
      internal.videoReview.getOrCreateSystemUser,
      {},
    );

    // If system user doesn't exist, create it
    if (!systemUserId) {
      systemUserId = await ctx.runMutation(
        internal.videoReview.createSystemUser,
        {},
      );
    }

    // Add AI feedback to discussion
    const aiMessage = args.approved
      ? `✅ AI Review: ${args.feedback}`
      : `❌ AI Review: ${args.feedback}`;

    await ctx.db.insert("contractVideoDiscussions", {
      contractVideoId: args.videoId,
      author: systemUserId,
      authorType: "ai",
      message: aiMessage,
      action: args.approved ? "approved" : "rejected",
    });

    // Update status based on AI decision
    let newStatus: string;
    if (args.approved) {
      newStatus = calculateNextStatusAfterApproval(
        "ai",
        campaign,
        false,
      ) as string;
    } else {
      newStatus = calculateStatusAfterRejection("ai", false) as string;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ctx.db.patch(args.videoId, { status: newStatus as any });

    return { newStatus };
  },
});

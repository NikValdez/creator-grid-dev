import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import {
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

export const getPaginatedCreatorVideoProjects = query({
  args: {
    contractId: v.id("creatorContracts"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    const projectInfo = [];

    const videoProjects = await ctx.db
      .query("creatorVideoProjects")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .order("desc")
      .collect();

    for (const project of videoProjects) {
      const versions = await ctx.db
        .query("creatorVideoVersion")
        .withIndex("by_project", (q) => q.eq("projectId", project._id))
        .collect();

      const versionsWithUrls = await Promise.all(
        versions.map(async (version, _index) => ({
          id: version._id,
          status: version.status,
          videoUrl:
            (await ctx.storage.getUrl(version.videoStorageId)) ||
            version.videoStorageId,
        })),
      );

      projectInfo.push({
        projectId: project._id,
        contractId: project.contractId,
        contractVideoId: project.contractVideoId,
        status: versions[versions.length - 1].status,
        title: project.title,
        versions: versionsWithUrls,
        createdAt: project._creationTime,
      });
    }

    return projectInfo;
  },
});

export const createCreatorVideoProject = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    videoStorageId: v.id("_storage"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const projectId = await ctx.db.insert("creatorVideoProjects", {
      contractId: args.contractId,
      title: args.title,
    });

    // Determine the first review stage based on campaign settings
    const firstStage = getFirstReviewStage(campaign);

    let initialStatus: string;
    if (firstStage === "none") {
      // No review required, approve immediately
      initialStatus = "approved";
    } else {
      // Move to first review stage automatically (no draft status)
      initialStatus = getVideoVersionStatus(firstStage, "reviewing") as string;
    }

    const versionId = await ctx.db.insert("creatorVideoVersion", {
      projectId: projectId,
      status: initialStatus as any,
      videoStorageId: args.videoStorageId,
    });

    // If AI review is the first stage, trigger AI review
    if (firstStage === "ai") {
      await ctx.scheduler.runAfter(0, internal.node.ai_reviewVideoVersion, {
        versionId: versionId,
      });
    }

    // Send notifications and emails based on the first stage
    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Get creator information - isAppFounderOrCreator returns creatorId for creators
    const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
    if (!creatorRecord || !("userId" in creatorRecord)) {
      throw new ConvexError("Creator record not found");
    }

    const creatorUser = await ctx.db.get(creatorRecord.userId);
    if (!creatorUser) {
      throw new ConvexError("Creator user not found");
    }

    // Get all founder emails for this app
    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    const founderEmails = [];

    // Only send founder notifications if brand review is the first stage (no AI or team review before it)
    if (firstStage === "brand") {
      for (const founder of founders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `A video version has been submitted for review by ${creatorUser.name}`,
          redirectTo: `${process.env.SITE_URL}/partnerships/${contract._id}?tab=videos&projectId=${projectId}&versionId=${versionId}`,
          isRead: false,
          appId: contract.appId,
        });

        const founderInfo = await ctx.db.get(founder.userId);
        if (founderInfo && founderInfo.email) {
          founderEmails.push(founderInfo.email as string);
        }
      }

      if (founderEmails.length > 0) {
        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.founderEmail
            .sendVideoSubmissionForReviewEmail,
          {
            appName: app.name,
            creatorName: (creatorUser.name as string) || "Unknown Creator",
            projectTitle: args.title,
            contractId: args.contractId,
            projectId: projectId,
            versionId: versionId,
            founderEmails,
          },
        );
      }
    }
    // If team review is first, send notification to team (TODO: implement team notification system)
    // For now, team members will see it in their dashboard

    return projectId;
  },
});

export const deleteCreatorVideoProject = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );
    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    // isAppFounderOrCreator returns creatorId if creator, userId if founder
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      // If we can successfully get a record and it has the expected creator fields,
      // then this is a creator ID
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      // If we can't get it as a creator record, then it's a founder/user ID
      isActuallyCreator = false;
    }

    // Only allow founders to delete projects
    if (isActuallyCreator) {
      throw new ConvexError("Unauthorized, only founders can delete projects");
    }

    // Delete all comments for all versions
    const versions = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .collect();

    for (const version of versions) {
      // Delete all comments for this version
      const comments = await ctx.db
        .query("creatorVideoComments")
        .withIndex("by_version", (q) => q.eq("versionId", version._id))
        .collect();

      for (const comment of comments) {
        await ctx.db.delete(comment._id);
      }

      // Delete the version
      await ctx.db.delete(version._id);
    }

    // Delete the project
    await ctx.db.delete(args.projectId);

    return {
      success: true,
    };
  },
});

export const getProjectVersions = query({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    const versions = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .collect();

    return versions;
  },
});

export const getVersionComments = query({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    versionId: v.id("creatorVideoVersion"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }
    const comments = await ctx.db
      .query("creatorVideoComments")
      .withIndex("by_version", (q) => q.eq("versionId", args.versionId))
      .order("desc") // Sort by creation time descending (most recent first)
      .collect();

    // Fetch user info for each comment author
    const userIds = [...new Set(comments.map((comment) => comment.author))];
    const users = await Promise.all(
      userIds.map(async (userId) => {
        const user = await ctx.db.get(userId);
        if (!user) {
          throw new ConvexError(`User ${userId} not found`);
        }
        return user;
      }),
    );

    // Create a map of user info by ID for easy lookup
    const userMap = new Map(users.map((user) => [user._id, user]));

    // Attach full user info to each comment
    const commentsWithUsers = comments.map((comment) => ({
      ...comment,
      author: userMap.get(comment.author) || comment.author,
    }));

    // Helper function to recursively build comment hierarchy
    const buildCommentHierarchy = (
      parentId: string | undefined,
    ): typeof commentsWithUsers => {
      return commentsWithUsers
        .filter((comment) => comment.replyTo === parentId)
        .map((comment) => ({
          ...comment,
          replies: buildCommentHierarchy(comment._id),
        }))
        .sort((a, b) => b._creationTime - a._creationTime);
    };

    // Get top-level comments (no replyTo) with their nested replies
    const commentsWithReplies = buildCommentHierarchy(undefined);

    return {
      comments: commentsWithReplies,
      versionId: args.versionId,
    };
  },
});

export const addVersionComment = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    message: v.string(),
    replyTo: v.optional(v.id("creatorVideoComments")),
    timestampRange: v.object({
      start: v.number(),
      end: v.optional(v.number()),
    }),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          type: v.string(), // MIME type
          size: v.number(),
        }),
      ),
    ),
    drawing: v.optional(v.string()), // SVG string for drawings
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const version = await ctx.db.get(args.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    const project = await ctx.db.get(version.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    const comment = await ctx.db.insert("creatorVideoComments", {
      versionId: args.versionId,
      author: user,
      message: args.message,
      replyTo: args.replyTo,
      timestampRange: args.timestampRange,
      attachments: args.attachments,
      drawing: args.drawing,
    });

    if (args.accountType === "creator") {
      const creator = await ctx.db.get(contract.creatorId);
      if (!creator) {
        throw new ConvexError("Creator not found");
      }

      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `A new comment has been added to ${project.title}`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${project.contractId}?tab=videos&projectId=${project._id}&versionId=${version._id}`,
        isRead: false,
        creatorId: creator._id,
      });
    } else {
      const appFounders = await ctx.db
        .query("appFounders")
        .withIndex("by_app", (q) => q.eq("appId", contract.appId))
        .collect();

      const creator = await ctx.db.get(contract.creatorId);
      if (!creator) {
        throw new ConvexError("Creator not found");
      }

      const creatorInfo = await ctx.db.get(creator.userId);
      if (!creatorInfo) {
        throw new ConvexError("Creator info not found");
      }

      if (!campaign.teamVideoReviewRequired) {
        for (const founder of appFounders) {
          await ctx.db.insert("notifications", {
            userId: founder.userId,
            message: `A new comment has been added by ${creatorInfo.name} to ${project.title}`,
            redirectTo: `${process.env.SITE_URL}/partnerships/${project.contractId}?tab=videos&projectId=${project._id}&versionId=${version._id}`,
            isRead: false,
            appId: contract.appId,
          });
        }
      }
    }

    return comment;
  },
});

export const deleteVersionComment = mutation({
  args: {
    commentId: v.id("creatorVideoComments"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const comment = await ctx.db.get(args.commentId);
    if (!comment) {
      throw new ConvexError("Comment not found");
    }

    const version = await ctx.db.get(comment.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    const project = await ctx.db.get(version.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    if (comment.attachments) {
      for (const attachment of comment.attachments) {
        await ctx.storage.delete(attachment.storageId);
      }
    }

    await ctx.db.patch(args.commentId, {
      message: "This comment has been deleted",
      attachments: undefined,
      drawing: undefined,
    });

    return {
      success: true,
    };
  },
});

export const editVersionComment = mutation({
  args: {
    commentId: v.id("creatorVideoComments"),
    message: v.string(),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const comment = await ctx.db.get(args.commentId);
    if (!comment) {
      throw new ConvexError("Comment not found");
    }

    const version = await ctx.db.get(comment.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    const project = await ctx.db.get(version.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    if (comment.author !== user) {
      throw new ConvexError(
        "Unauthorized, you are not the author of this comment",
      );
    }

    await ctx.db.patch(args.commentId, {
      message: args.message,
    });

    return {
      success: true,
    };
  },
});

export const deleteCreatorVideoVersion = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const version = await ctx.db.get(args.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    const project = await ctx.db.get(version.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    // isAppFounderOrCreator returns creatorId if creator, userId if founder
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      // If we can successfully get a record and it has the expected creator fields,
      // then this is a creator ID
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      // If we can't get it as a creator record, then it's a founder/user ID
      isActuallyCreator = false;
    }

    // Only allow founders to delete versions
    if (isActuallyCreator) {
      throw new ConvexError("Unauthorized, only founders can delete versions");
    }

    // Check that this is not the last version
    const allVersions = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .collect();

    if (allVersions.length <= 1) {
      throw new ConvexError(
        "Cannot delete the last version. A project must have at least one version.",
      );
    }

    // Delete all comments for this version
    const comments = await ctx.db
      .query("creatorVideoComments")
      .withIndex("by_version", (q) => q.eq("versionId", args.versionId))
      .collect();

    for (const comment of comments) {
      if (comment.attachments) {
        for (const attachment of comment.attachments) {
          await ctx.storage.delete(attachment.storageId);
        }
      }
      await ctx.db.delete(comment._id);
    }

    // Delete the version's video from storage
    await ctx.storage.delete(version.videoStorageId);

    // Delete the version
    await ctx.db.delete(args.versionId);

    return {
      success: true,
    };
  },
});

export const submitVersionForReview = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    versionId: v.id("creatorVideoVersion"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    // isAppFounderOrCreator returns creatorId if creator, userId if founder
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      // If we can successfully get a record and it has the expected creator fields,
      // then this is a creator ID
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      // If we can't get it as a creator record, then it's a founder/user ID
      isActuallyCreator = false;
    }

    // Only allow creators to submit for review
    if (!isActuallyCreator) {
      throw new ConvexError(
        "Unauthorized, only creators can submit videos for review",
      );
    }

    const version = await ctx.db.get(args.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    if (version.status === "approved") {
      throw new ConvexError("Version is already approved");
    } else if (
      version.status === "ai_reviewing" ||
      version.status === "team_reviewing" ||
      version.status === "brand_reviewing"
    ) {
      throw new ConvexError("Version is already in review");
    }

    // Determine the first review stage based on campaign settings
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
    await ctx.db.patch(args.versionId, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      status: newStatus as any,
    });

    // If AI review is the first stage, trigger AI review
    if (firstStage === "ai") {
      await ctx.scheduler.runAfter(0, internal.node.ai_reviewVideoVersion, {
        versionId: args.versionId,
      });
    }

    // Send notifications and emails based on the first stage
    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Get creator information - isAppFounderOrCreator returns creatorId for creators
    const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
    if (!creatorRecord || !("userId" in creatorRecord)) {
      throw new ConvexError("Creator record not found");
    }

    const creatorUser = await ctx.db.get(creatorRecord.userId);
    if (!creatorUser) {
      throw new ConvexError("Creator user not found");
    }

    // Get all founder emails for this app
    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    const founderEmails = [];

    // Only send founder notifications if brand review is the first stage (no AI or team review before it)
    if (firstStage === "brand") {
      for (const founder of founders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `A video version has been submitted for review by ${creatorUser.name}`,
          redirectTo: `${process.env.SITE_URL}/partnerships/${project.contractId}?tab=videos&projectId=${project._id}&versionId=${version._id}`,
          isRead: false,
          appId: contract.appId,
        });

        const founderInfo = await ctx.db.get(founder.userId);
        if (founderInfo && founderInfo.email) {
          founderEmails.push(founderInfo.email as string);
        }
      }

      if (founderEmails.length > 0) {
        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.founderEmail
            .sendVideoSubmissionForReviewEmail,
          {
            appName: app.name,
            creatorName: (creatorUser.name as string) || "Unknown Creator",
            projectTitle: project.title,
            contractId: project.contractId,
            projectId: project._id,
            versionId: version._id,
            founderEmails,
          },
        );
      }
    }
    // If team review is first, send notification to team (TODO: implement team notification system)
    // For now, team members will see it in their dashboard

    return {
      success: true,
      newStatus,
    };
  },
});

export const uploadNewVersion = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    videoStorageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    // isAppFounderOrCreator returns creatorId if creator, userId if founder
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      // If we can successfully get a record and it has the expected creator fields,
      // then this is a creator ID
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      // If we can't get it as a creator record, then it's a founder/user ID
      isActuallyCreator = false;
    }

    // Only allow creators to submit for review
    if (!isActuallyCreator) {
      throw new ConvexError(
        "Unauthorized, only creators can submit videos for review",
      );
    }

    const versions = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .collect();

    if (versions.some((v) => v.status === "approved")) {
      throw new ConvexError(
        "Video Project has already been approved, please create a new project",
      );
    }

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Determine the first review stage based on campaign settings
    const firstStage = getFirstReviewStage(campaign);

    let initialStatus: string;
    if (firstStage === "none") {
      // No review required, approve immediately
      initialStatus = "approved";
    } else {
      // Move to first review stage automatically (no draft status)
      initialStatus = getVideoVersionStatus(firstStage, "reviewing") as string;
    }

    const versionId = await ctx.db.insert("creatorVideoVersion", {
      projectId: args.projectId,
      status: initialStatus as any,
      videoStorageId: args.videoStorageId,
    });

    // If AI review is the first stage, trigger AI review
    if (firstStage === "ai") {
      await ctx.scheduler.runAfter(0, internal.node.ai_reviewVideoVersion, {
        versionId: versionId,
      });
    }

    // Send notifications and emails based on the first stage
    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Get creator information - isAppFounderOrCreator returns creatorId for creators
    const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
    if (!creatorRecord || !("userId" in creatorRecord)) {
      throw new ConvexError("Creator record not found");
    }

    const creatorUser = await ctx.db.get(creatorRecord.userId);
    if (!creatorUser) {
      throw new ConvexError("Creator user not found");
    }

    // Get all founder emails for this app
    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    const founderEmails = [];

    // Only send founder notifications if brand review is the first stage (no AI or team review before it)
    if (firstStage === "brand") {
      for (const founder of founders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `A video version has been submitted for review by ${creatorUser.name}`,
          redirectTo: `${process.env.SITE_URL}/partnerships/${contract._id}?tab=videos&projectId=${project._id}&versionId=${versionId}`,
          isRead: false,
          appId: contract.appId,
        });

        const founderInfo = await ctx.db.get(founder.userId);
        if (founderInfo && founderInfo.email) {
          founderEmails.push(founderInfo.email as string);
        }
      }

      if (founderEmails.length > 0) {
        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.founderEmail
            .sendVideoSubmissionForReviewEmail,
          {
            appName: app.name,
            creatorName: (creatorUser.name as string) || "Unknown Creator",
            projectTitle: project.title,
            contractId: contract._id,
            projectId: project._id,
            versionId: versionId,
            founderEmails,
          },
        );
      }
    }
    // If team review is first, send notification to team (TODO: implement team notification system)
    // For now, team members will see it in their dashboard

    return {
      success: true,
    };
  },
});

export const updateVersionStatus = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    versionId: v.id("creatorVideoVersion"),
    status: v.union(
      v.literal("draft"),
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("brand_reviewing"),
      v.literal("team_rejected"),
      v.literal("needs_review"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const version = await ctx.db.get(args.versionId);
    if (!version) {
      throw new ConvexError("Version not found");
    }

    const project = await ctx.db.get(version.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    // isAppFounderOrCreator returns creatorId if creator, userId if founder
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      // If we can successfully get a record and it has the expected creator fields,
      // then this is a creator ID
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      // If we can't get it as a creator record, then it's a founder/user ID
      isActuallyCreator = false;
    }

    // Only allow founders to update the status of a video
    if (isActuallyCreator) {
      throw new ConvexError(
        "Unauthorized, only founders can update the status of a video",
      );
    }

    await ctx.db.patch(args.versionId, {
      status: args.status,
    });

    // Send email notification to creator when status changes to a terminal state
    if (
      args.status === "approved" ||
      args.status === "rejected" ||
      args.status === "team_rejected" ||
      args.status === "needs_review"
    ) {
      const app = await ctx.db.get(contract.appId);
      if (!app) {
        throw new ConvexError("App not found");
      }

      // Get the creator for this project
      const creatorContract = await ctx.db.get(project.contractId);
      if (!creatorContract) {
        throw new ConvexError("Creator contract not found");
      }

      const creator = await ctx.db.get(creatorContract.creatorId);
      if (!creator) {
        throw new ConvexError("Creator not found");
      }

      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser || !creatorUser.email) {
        throw new ConvexError("Creator user or email not found");
      }

      const statusMessage =
        args.status === "approved"
          ? "approved"
          : args.status === "rejected"
            ? "rejected"
            : args.status === "needs_review"
              ? "needs review"
              : "rejected by team";

      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `Your video ${project.title} has been ${statusMessage}`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${project.contractId}?tab=videos&projectId=${project._id}&versionId=${version._id}`,
        isRead: false,
        creatorId: creator._id,
      });

      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.creatorEmail.sendVideoStatusUpdateEmail,
        {
          email: creatorUser.email as string,
          appName: app.name,
          projectTitle: project.title,
          status: args.status,
          contractId: project.contractId,
          projectId: project._id,
          versionId: version._id,
        },
      );
    }

    return {
      success: true,
    };
  },
});

export const getAppFoundersByProjectId = query({
  args: {
    projectId: v.id("creatorVideoProjects"),
  },
  handler: async (ctx, args) => {
    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    return appFounders.map((appFounder) => appFounder.userId);
  },
});

export const getCreatorConnectedAccounts = query({
  args: {
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    if (args.accountType !== "creator") {
      throw new ConvexError("Only creators can view connected accounts");
    }

    // Get the creator record
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Get the creator's auth tokens
    const authTokens = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    if (!authTokens) {
      return {
        instagram: [],
        tiktok: [],
        youtube: [],
      };
    }

    return {
      instagram:
        authTokens.instagram?.map((account) => ({
          platform: "instagram" as const,
          handle: account.handle,
          followerCount: account.followerCount,
        })) || [],
      tiktok:
        authTokens.tiktok?.map((account) => ({
          platform: "tiktok" as const,
          handle: account.handle,
          followerCount: account.followerCount,
        })) || [],
      youtube:
        authTokens.youtube?.map((account) => ({
          platform: "youtube" as const,
          handle: account.handle,
          followerCount: account.followerCount,
        })) || [],
    };
  },
});

export const updateProjectPlannedPlatforms = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
    plannedPlatforms: v.array(
      v.object({
        platform: v.union(
          v.literal("youtube"),
          v.literal("tiktok"),
          v.literal("instagram"),
          v.literal("youtube-shorts"),
        ),
        handle: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const project = await ctx.db.get(args.projectId);
    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    // Verify that the user is actually a creator (don't trust client accountType)
    let isActuallyCreator = false;
    try {
      const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
      if (creatorRecord && "userId" in creatorRecord) {
        isActuallyCreator = true;
      }
    } catch (error) {
      isActuallyCreator = false;
    }

    // Only allow creators to update planned platforms
    if (!isActuallyCreator) {
      throw new ConvexError(
        "Unauthorized, only creators can update planned platforms",
      );
    }

    await ctx.db.patch(args.projectId, {
      plannedPlatforms: args.plannedPlatforms,
    });

    return {
      success: true,
    };
  },
});

export const getAttachmentUrl = query({
  args: {
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const url = await ctx.storage.getUrl(args.storageId);
    return url;
  },
});

export const mergeVideoProjects = mutation({
  args: {
    sourceProjectId: v.id("creatorVideoProjects"),
    targetProjectId: v.id("creatorVideoProjects"),
    accountType: v.union(
      v.literal("creator"),
      v.literal("brand"),
      v.literal("team"),
    ),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    // Get both projects
    const sourceProject = await ctx.db.get(args.sourceProjectId);
    if (!sourceProject) {
      throw new ConvexError("Source project not found");
    }

    const targetProject = await ctx.db.get(args.targetProjectId);
    if (!targetProject) {
      throw new ConvexError("Target project not found");
    }

    // Verify both projects belong to the same contract
    if (sourceProject.contractId !== targetProject.contractId) {
      throw new ConvexError("Projects must belong to the same contract");
    }

    // Get contract to check permissions
    const contract = await ctx.db.get(sourceProject.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Check if user is admin (team member or app founder)
    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Check if user is app founder/admin
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", app._id),
      )
      .first();

    // Check if user is team member (using accountType "team")
    // and verify they have access via isCampaignFounderOrCampaignCreator
    const isAppFounderOrCreator = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType as "creator" | "brand",
        campaignId: contract.campaignId,
      },
    );

    // Only allow admins (founders/brand) to merge, not creators
    if (!isAppFounder && !isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized: Only admins can merge projects");
    }

    // Verify user is actually a founder (not a creator)
    // Only check if isAppFounderOrCreator is truthy (not false) and not an app founder
    if (
      !isAppFounder &&
      isAppFounderOrCreator &&
      typeof isAppFounderOrCreator === "string"
    ) {
      let isActuallyCreator = false;
      try {
        const creatorRecord = await ctx.db.get(isAppFounderOrCreator);
        if (creatorRecord && "userId" in creatorRecord) {
          isActuallyCreator = true;
        }
      } catch (error) {
        isActuallyCreator = false;
      }

      if (isActuallyCreator) {
        throw new ConvexError("Unauthorized: Only admins can merge projects");
      }
    }

    // Get all versions from source project
    const sourceVersions = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", args.sourceProjectId))
      .collect();

    // Move all versions to target project
    for (const version of sourceVersions) {
      await ctx.db.patch(version._id, {
        projectId: args.targetProjectId,
      });
    }

    // Handle contractVideoId: if source has one and target doesn't, transfer it
    if (sourceProject.contractVideoId && !targetProject.contractVideoId) {
      await ctx.db.patch(args.targetProjectId, {
        contractVideoId: sourceProject.contractVideoId,
      });
    }

    // Handle plannedPlatforms: merge if both have them
    if (sourceProject.plannedPlatforms && targetProject.plannedPlatforms) {
      // Combine unique platforms
      const combinedPlatforms = [
        ...targetProject.plannedPlatforms,
        ...sourceProject.plannedPlatforms.filter(
          (sp) =>
            !targetProject.plannedPlatforms!.some(
              (tp) => tp.platform === sp.platform && tp.handle === sp.handle,
            ),
        ),
      ];
      await ctx.db.patch(args.targetProjectId, {
        plannedPlatforms: combinedPlatforms,
      });
    } else if (
      sourceProject.plannedPlatforms &&
      !targetProject.plannedPlatforms
    ) {
      await ctx.db.patch(args.targetProjectId, {
        plannedPlatforms: sourceProject.plannedPlatforms,
      });
    }

    // Delete the source project (versions and comments are already moved/linked)
    await ctx.db.delete(args.sourceProjectId);

    return {
      success: true,
      mergedVersionsCount: sourceVersions.length,
    };
  },
});

export const getVideoProjectInternal = internalQuery({
  args: {
    projectId: v.id("creatorVideoProjects"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.projectId);
  },
});

export const getVideoVersionInternal = internalQuery({
  args: {
    versionId: v.id("creatorVideoVersion"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.versionId);
  },
});

export const getLatestVideoVersionInternal = internalQuery({
  args: {
    projectId: v.id("creatorVideoProjects"),
  },
  handler: async (ctx, args) => {
    const latestVersion = await ctx.db
      .query("creatorVideoVersion")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .order("desc")
      .first();
    return latestVersion;
  },
});

export const linkProjectToContractVideoInternal = internalMutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    contractVideoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.projectId, {
      contractVideoId: args.contractVideoId,
    });
  },
});

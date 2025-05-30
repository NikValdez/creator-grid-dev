import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { api } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";

export const getPaginatedCreatorVideoProjects = query({
  args: {
    contractId: v.id("creatorContracts"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    paginationOpts: paginationOptsValidator,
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
      api.helpers.isAppFounderOrAppCreator,
      {
        accountType: args.accountType,
        appId: contract.appId,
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
      .paginate(args.paginationOpts);

    for (const project of videoProjects.page) {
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
        status: versions[versions.length - 1].status,
        title: project.title,
        versions: versionsWithUrls,
        createdAt: project._creationTime,
      });
    }

    return {
      ...videoProjects,
      page: projectInfo,
    };
  },
});

export const createCreatorVideoProject = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    const projectId = await ctx.db.insert("creatorVideoProjects", {
      contractId: args.contractId,
      title: args.title,
    });

    await ctx.db.insert("creatorVideoVersion", {
      projectId: projectId,
      status: "draft",
      videoStorageId: args.videoStorageId,
    });

    return projectId;
  },
});

export const getProjectVersions = query({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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

    // Separate top-level comments and replies
    const topLevelComments = commentsWithUsers.filter(
      (comment) => !comment.replyTo,
    );
    const replies = commentsWithUsers.filter((comment) => comment.replyTo);

    // Build the comment hierarchy by attaching replies to their parent comments
    const commentsWithReplies = topLevelComments.map((comment) => ({
      ...comment,
      replies: replies.filter((reply) => reply.replyTo === comment._id),
    }));

    // Sort top-level comments by creation time descending (most recent first)
    const sortedCommentsWithReplies = commentsWithReplies.sort(
      (a, b) => b._creationTime - a._creationTime,
    );

    return {
      comments: sortedCommentsWithReplies,
      versionId: args.versionId,
    };
  },
});

export const addVersionComment = mutation({
  args: {
    versionId: v.id("creatorVideoVersion"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    message: v.string(),
    replyTo: v.optional(v.id("creatorVideoComments")),
    timestampRange: v.object({
      start: v.number(),
      end: v.optional(v.number()),
    }),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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
    });

    return comment;
  },
});

export const deleteVersionComment = mutation({
  args: {
    commentId: v.id("creatorVideoComments"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
    );

    if (!isAppFounderOrCreator) {
      throw new ConvexError("Unauthorized");
    }

    await ctx.db.patch(args.commentId, {
      message: "This comment has been deleted",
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
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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

export const submitVersionForReview = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    versionId: v.id("creatorVideoVersion"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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
    } else if (version.status === "review") {
      throw new ConvexError("Version is already in review");
    }

    await ctx.db.patch(args.versionId, {
      status: "review",
    });

    return {
      success: true,
    };
  },
});

export const uploadNewVersion = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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

    if (versions.length) {
      await ctx.db.insert("creatorVideoVersion", {
        projectId: args.projectId,
        status: "draft",
        videoStorageId: args.videoStorageId,
      });
    } else {
      await ctx.db.insert("creatorVideoVersion", {
        projectId: args.projectId,
        status: "draft",
        videoStorageId: args.videoStorageId,
      });
    }

    return {
      success: true,
    };
  },
});

export const updateVersionStatus = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    versionId: v.id("creatorVideoVersion"),
    status: v.union(
      v.literal("draft"),
      v.literal("review"),
      v.literal("approved"),
      v.literal("needs_revision"),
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
      api.helpers.isAppFounderOrAppCreator,
      { accountType: args.accountType, appId: contract.appId },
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
    if (isActuallyCreator) {
      throw new ConvexError(
        "Unauthorized, only founders can update the status of a video",
      );
    }

    await ctx.db.patch(args.versionId, {
      status: args.status,
    });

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

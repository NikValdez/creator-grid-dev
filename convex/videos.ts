import { ConvexError, v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { api, internal } from "./_generated/api";

import { getAuthUserId } from "@convex-dev/auth/server";

export const getCreatorVideoInternal = internalQuery({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("contractVideos")
      .withIndex("by_url_and_creator", (q) =>
        q.eq("url", args.url).eq("creatorId", args.creatorId),
      )
      .first();
  },
});
// TODO: probably need to get the video stats first before adding the video to the partnership
// especially since i need to check the timestamp of the video to make sure it's posted during the partnership
export const addPartnershipVideo = action({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: partnership.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to add a video to this partnership",
      );
    }

    if (partnership.status !== "active") {
      throw new ConvexError("Partnership is not active");
    }

    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: args.url,
        creatorId: creator.id,
      },
    );

    if (existingVideo) {
      throw new ConvexError("Video with this url already exists");
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: args.url,
      creatorId: creator.id,
    });

    if (!stats) {
      throw new ConvexError(
        "Could not get video stats, please try reconnecting your social account",
      );
    }

    if (stats.postDate < partnership.startDate) {
      throw new ConvexError("Video was posted before the partnership started");
    }

    await ctx.runMutation(internal.videos.createUpdateVideoStats, {
      contractId: args.contractId,
      appId: partnership.appId,
      url: args.url,
      creatorId: creator.id,
      title: stats?.title,
      postDate: Date.now(),
      platform: stats?.platform,
      views: stats?.views,
      likes: stats?.likes,
      shares: stats?.shares,
      bookmarks: stats?.bookmarks,
      comments: stats?.comments,
    });
  },
});

export const createUpdateVideoStats = internalMutation({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
    contractId: v.optional(v.id("creatorContracts")),
    appId: v.optional(v.id("apps")),
    // Video details
    title: v.optional(v.string()),
    postDate: v.optional(v.number()),
    platform: v.optional(v.string()),
    views: v.optional(v.number()),
    likes: v.optional(v.number()),
    shares: v.optional(v.number()),
    bookmarks: v.optional(v.number()),
    comments: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db
      .query("contractVideos")
      .withIndex("by_url_and_creator", (q) =>
        q.eq("url", args.url).eq("creatorId", args.creatorId),
      )
      .first();

    if (!video) {
      if (!args.contractId || !args.appId) {
        throw new Error("Contract ID and App ID are required");
      }
      await ctx.db.insert("contractVideos", {
        contractId: args.contractId,
        creatorId: args.creatorId,
        appId: args.appId,
        postDate: args.postDate,
        title: args.title,
        platform: args.platform,
        views: args.views,
        likes: args.likes,
        shares: args.shares ?? undefined,
        bookmarks: args.bookmarks ?? undefined,
        comments: args.comments,
        url: args.url,
        isPaid: false,
      });
    } else {
      await ctx.db.patch(video._id, {
        title: args.title ?? video.title,
        postDate: args.postDate ?? video.postDate,
        platform: args.platform ?? video.platform,
        views: args.views ?? video.views,
        likes: args.likes ?? video.likes,
        comments: args.comments ?? video.comments,
        shares: args.shares ?? video.shares,
        bookmarks: args.bookmarks ?? video.bookmarks,
      });
    }
  },
});

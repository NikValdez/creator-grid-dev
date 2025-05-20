import { internalMutation, mutation } from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// TODO: probably need to get the video stats first before adding the video to the partnership
// especially since i need to check the timestamp of the video to make sure it's posted during the partnership
export const addPartnershipVideo = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    const partnership = await ctx.db.get(args.contractId);

    if (!partnership) {
      throw new Error("Partnership not found");
    }

    const creator = await ctx.db.get(partnership.creatorId);

    if (!creator) {
      throw new Error("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new Error(
        "You are not authorized to add a video to this partnership",
      );
    }

    if (partnership.status !== "active") {
      throw new Error("Partnership is not active");
    }

    const existingVideo = await ctx.db
      .query("contractVideos")
      .withIndex("by_url_and_creator", (q) =>
        q.eq("url", args.url).eq("creatorId", creator._id),
      )
      .first();

    if (existingVideo) {
      throw new Error("Video with this url already exists");
    }

    await ctx.db.insert("contractVideos", {
      contractId: args.contractId,
      creatorId: creator._id,
      appId: partnership.appId,
      postDate: Date.now(), // temporary, will be updated by the social media api but needed to display the video on the dashboard as needed for daterange calculation
      url: args.url,
      isPaid: false,
    });

    await ctx.scheduler.runAfter(0, internal.socials.getVideoStats, {
      url: args.url,
      creatorId: creator._id,
    });
  },
});

export const updateVideoStats = internalMutation({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),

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
      throw new Error("Video not found");
    }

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
  },
});

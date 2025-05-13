import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";

export const getCreatorInternal = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    return creator;
  },
});

export const updateCreator = mutation({
  args: {
    bio: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    await ctx.db.patch(creator._id, {
      bio: args.bio,
    });
  },
});

export const getCreator = query({
  args: {
    userId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    if (!args.userId) {
      return null;
    }
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId as Id<"users">))
      .first();
    return creator;
  },
});

export const updateCreatorProfile = internalMutation({
  args: {
    creatorId: v.id("creators"),
    instagramAccessToken: v.optional(v.string()),
    tiktokAccessToken: v.optional(v.string()),
    tiktokRefreshToken: v.optional(v.string()),
    youtubeAccessToken: v.optional(v.string()),
    youtubeRefreshToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new Error("Creator not found");
    }

    await ctx.db.patch(args.creatorId, {
      instagramAccessToken:
        args.instagramAccessToken ?? creator.instagramAccessToken,
      tiktokAccessToken: args.tiktokAccessToken ?? creator.tiktokAccessToken,
      tiktokRefreshToken: args.tiktokRefreshToken ?? creator.tiktokRefreshToken,
      youtubeAccessToken: args.youtubeAccessToken ?? creator.youtubeAccessToken,
      youtubeRefreshToken:
        args.youtubeRefreshToken ?? creator.youtubeRefreshToken,
    });
  },
});

export const updateBio = mutation({
  args: {
    bio: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new Error("Creator not found");
    }

    await ctx.db.patch(creator._id, {
      bio: args.bio,
    });
  },
});

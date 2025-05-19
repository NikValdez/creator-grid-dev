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

export const getCreatorByUserId = query({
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
    if (!creator) return null;
    return {
      _id: creator._id,
      _creationTime: creator._creationTime,
      userId: creator.userId,
      bio: creator.bio,
      tiktokHandle: creator.tiktokHandle,
      instagramHandle: creator.instagramHandle,
      youtubeHandle: creator.youtubeHandle,
    };
  },
});

export const getCreatorByCreatorId = query({
  args: {
    creatorId: v.optional(v.id("creators")),
  },
  handler: async (ctx, args) => {
    if (!args.creatorId) {
      return null;
    }

    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new Error("Creator not found");
    }
    const userInfo = await ctx.db.get(creator?.userId as Id<"users">);
    if (!userInfo) {
      throw new Error("User not found");
    }

    return {
      id: creator._id,
      name: userInfo.name,
      email: userInfo.email,
      bio: creator.bio,
      profileImage: userInfo.image,
      phone: userInfo.phone,
      tiktokHandle: creator.tiktokHandle,
      instagramHandle: creator.instagramHandle,
      youtubeHandle: creator.youtubeHandle,
    };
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

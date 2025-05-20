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

export const updateCreatorInternal = internalMutation({
  args: {
    creatorId: v.id("creators"),
    followerCount: v.optional(v.number()),
    postCount: v.optional(v.number()),
    // totalViews: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    await ctx.db.patch(creator._id, {
      followerCount: args.followerCount ?? creator.followerCount,
      postCount: args.postCount ?? creator.postCount,
      //   totalViews: args.totalViews ?? creator.totalViews,
    });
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

    const creatorSocials = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    return {
      _id: creator._id,
      _creationTime: creator._creationTime,
      userId: creator.userId,
      bio: creator.bio,
      tiktokHandles: creatorSocials?.tiktok?.map((tiktok) => tiktok.handle),
      instagramHandles: creatorSocials?.instagram?.map(
        (instagram) => instagram.handle,
      ),
      youtubeHandles: creatorSocials?.youtube?.map((youtube) => youtube.handle),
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

    const creatorSocials = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    if (!creatorSocials) {
      throw new Error("Creator socials not found");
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
      followerCount: creator.followerCount,
      postCount: creator.postCount,
      profileImage: userInfo.image,
      phone: userInfo.phone,
      tiktokHandles: creatorSocials?.tiktok?.map((tiktok) => tiktok.handle),
      instagramHandles: creatorSocials?.instagram?.map(
        (instagram) => instagram.handle,
      ),
      youtubeHandles: creatorSocials?.youtube?.map((youtube) => youtube.handle),
    };
  },
});

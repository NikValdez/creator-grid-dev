import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";

export const createApp = mutation({
  args: {
    name: v.string(),
    description: v.string(),
    website: v.optional(v.string()),
    iosAppStoreLink: v.optional(v.string()),
    androidAppStoreLink: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }

    // Create the app
    const appId = await ctx.db.insert("apps", {
      ...args,
      status: "inactive",
    });

    // Create the app founder relationship
    await ctx.db.insert("appFounders", {
      userId,
      appId,
      role: "admin",
    });

    return appId;
  },
});

export const updateApp = mutation({
  args: {
    appId: v.id("apps"),
    description: v.optional(v.string()),
    website: v.optional(v.string()),
    iosAppStoreLink: v.optional(v.string()),
    androidAppStoreLink: v.optional(v.string()),
    testflight: v.optional(v.string()),
    brief: v.optional(v.string()),
    budgetCpmMin: v.optional(v.number()),
    budgetCpmMax: v.optional(v.number()),
    budgetFlatFeeMin: v.optional(v.number()),
    budgetFlatFeeMax: v.optional(v.number()),
    status: v.optional(v.union(v.literal("active"), v.literal("inactive"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    // Check if the user is a founder of this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new Error("Not authorized to update this app");
    }

    const existingApp = await ctx.db.get(args.appId);

    // Update the app
    await ctx.db.patch(args.appId, {
      description: args.description ?? existingApp?.description,
      website: args.website ?? existingApp?.website,
      iosAppStoreLink: args.iosAppStoreLink ?? existingApp?.iosAppStoreLink,
      androidAppStoreLink:
        args.androidAppStoreLink ?? existingApp?.androidAppStoreLink,
      testflight: args.testflight ?? existingApp?.testflight,
      creatorBrief: args.brief ?? existingApp?.creatorBrief,
      budgetCpmMin: args.budgetCpmMin ?? existingApp?.budgetCpmMin,
      budgetCpmMax: args.budgetCpmMax ?? existingApp?.budgetCpmMax,
      budgetFlatFeeMin: args.budgetFlatFeeMin ?? existingApp?.budgetFlatFeeMin,
      budgetFlatFeeMax: args.budgetFlatFeeMax ?? existingApp?.budgetFlatFeeMax,
      status: args.status ?? existingApp?.status,
    });
  },
});

export const getApp = query({
  args: {
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return null;
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("Not authorized to access this app");
    }

    const app = await ctx.db.get(args.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    return app;
  },
});

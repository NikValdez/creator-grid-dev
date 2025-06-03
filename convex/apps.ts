import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";

export const createApp = mutation({
  args: {
    name: v.string(),
    logo: v.optional(v.string()),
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
    logo: v.optional(v.union(v.string(), v.id("_storage"))),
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
      logo: args.logo ?? existingApp?.logo,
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

    const app = await ctx.db.get(args.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    return app;
  },
});

// need to keep in mind that this is not a soft delete, it will delete the app and all associated data
// also need to make sure that no unpaid contracts are left behind in the future
export const deleteApp = mutation({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!isAppFounder || isAppFounder.role !== "admin") {
      throw new ConvexError("Not authorized to delete this app");
    }

    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    if (contracts.some((contract) => contract.status === "active")) {
      throw new ConvexError("Cannot delete app with active contracts");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    for (const video of videos) {
      await ctx.db.delete(video._id);
    }

    for (const contract of contracts) {
      const creatorVideoProjects = await ctx.db
        .query("creatorVideoProjects")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();

      for (const project of creatorVideoProjects) {
        const creatorVideoVersion = await ctx.db
          .query("creatorVideoVersion")
          .withIndex("by_project", (q) => q.eq("projectId", project._id))
          .collect();

        for (const version of creatorVideoVersion) {
          const creatorVideoComments = await ctx.db
            .query("creatorVideoComments")
            .withIndex("by_version", (q) => q.eq("versionId", version._id))
            .collect();

          for (const comment of creatorVideoComments) {
            await ctx.db.delete(comment._id);
          }
          await ctx.storage.delete(version.videoStorageId);
          await ctx.db.delete(version._id);
        }
        await ctx.db.delete(project._id);
      }

      await ctx.db.delete(contract._id);
    }

    const applications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    for (const application of applications) {
      await ctx.db.delete(application._id);
    }

    const appfounderInvites = await ctx.db
      .query("appFounderInvites")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    for (const invite of appfounderInvites) {
      await ctx.db.delete(invite._id);
    }

    const creatorInvites = await ctx.db
      .query("creatorInvites")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    for (const invite of creatorInvites) {
      await ctx.db.delete(invite._id);
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    for (const appFounder of appFounders) {
      await ctx.db.delete(appFounder._id);
    }

    await ctx.db.delete(args.appId);
  },
});

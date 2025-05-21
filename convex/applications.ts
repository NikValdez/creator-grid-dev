import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";

export const submitApplication = mutation({
  args: {
    appId: v.id("apps"),
    links: v.array(v.string()),
    additionalInfo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const existingApplication = await ctx.db
      .query("creatorApplications")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", creator._id).eq("appId", args.appId),
      )
      .first();

    if (existingApplication && existingApplication.status === "pending") {
      throw new ConvexError("Application already exists");
    }

    const existingContract = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", creator._id).eq("appId", args.appId),
      )
      .order("desc")
      .first();

    if (
      existingContract &&
      (existingContract.status === "active" ||
        existingContract.status === "pendingApproval")
    ) {
      throw new ConvexError(
        "A partnership already exists for this creator and app",
      );
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (appFounders) {
      throw new ConvexError(
        "Creator cannot apply to partner with their own app",
      );
    }

    const application = await ctx.db.insert("creatorApplications", {
      creatorId: creator._id,
      appId: args.appId,
      status: "pending",
      message: args.additionalInfo || "",
      links: args.links,
    });

    return application;
  },
});

//TODO: send email to creator with status update (basically either approve or reject)
export const updateApplication = mutation({
  args: {
    applicationId: v.id("creatorApplications"),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    rejectionReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const application = await ctx.db.get(args.applicationId);

    if (!application) {
      throw new ConvexError("Application not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", application.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "You are not authorized to update this application",
      );
    }

    const updatedApplication = await ctx.db.patch(args.applicationId, {
      status: args.status,
      respondedAt: Date.now(),
      rejectionReason: args.rejectionReason,
    });

    return updatedApplication;
  },
});

export const getApplicationForApp = query({
  args: {
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return null;
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      return null;
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      return null;
    }

    const application = await ctx.db
      .query("creatorApplications")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", creator._id).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    return application;
  },
});

export const getPublicAppInfo = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    return {
      _id: app._id,
      name: app.name,
      description: app.description,
      logo: app.logo,
      iosAppStoreLink: app.iosAppStoreLink,
      androidAppStoreLink: app.androidAppStoreLink,
      status: app.status,
      creatorBrief: app.creatorBrief,
      budgetCpmMin: app.budgetCpmMin,
      budgetCpmMax: app.budgetCpmMax,
      budgetFlatFeeMin: app.budgetFlatFeeMin,
      budgetFlatFeeMax: app.budgetFlatFeeMax,
      testflight: app.testflight,
    };
  },
});

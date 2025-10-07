import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { APPROVED_STRIPE_CONNECT_COUNTRIES } from "./constants";
import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export const getApplicationVideoUrl = query({
  args: {
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.storage.getUrl(args.storageId);
  },
});

export const submitApplication = mutation({
  args: {
    campaign: v.id("campaigns"),
    links: v.array(v.id("_storage")),
    additionalInfo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const userInfo = await ctx.db.get(userId);

    if (!userInfo) {
      throw new ConvexError("User not found");
    }

    const campaign = await ctx.db.get(args.campaign);

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    if (campaign.status !== "active") {
      throw new ConvexError("You cannot apply to a campaign that has ended");
    }

    const app = await ctx.db.get(campaign.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const existingApplications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaign).eq("creatorId", creator._id),
      )
      .order("desc")
      .collect();

    const hasPendingApplication = existingApplications.some(
      (application) => application.status === "pending",
    );

    if (hasPendingApplication) {
      throw new ConvexError("Application already exists");
    }

    const existingContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaign).eq("creatorId", creator._id),
      )
      .collect();

    const hasActiveContract = existingContracts.some(
      (contract) =>
        contract.status === "active" || contract.status === "pendingApproval",
    );

    if (hasActiveContract) {
      throw new ConvexError(
        "A partnership already exists for this creator and app",
      );
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", app._id))
      .collect();

    if (appFounders.some((founder) => founder.userId === userId)) {
      throw new ConvexError(
        "Creator cannot apply to partner with their own app",
      );
    }

    // Check if creator's country is eligible for this campaign
    if (!userInfo.placeOfResidence) {
      throw new ConvexError(
        "Please complete your profile with your country of residence before applying to campaigns",
      );
    }

    const eligibleCountries = campaign.eligibleCountries?.length
      ? campaign.eligibleCountries
      : APPROVED_STRIPE_CONNECT_COUNTRIES;

    if (!eligibleCountries.includes(userInfo.placeOfResidence)) {
      throw new ConvexError(
        "This campaign is not available in your country. Please check the eligible countries list.",
      );
    }

    const founderEmails = [];

    for (const founder of appFounders) {
      const founderInfo = await ctx.db.get(founder.userId);
      if (founderInfo) {
        if (founderInfo.email) {
          founderEmails.push(founderInfo.email as string);
        }
      }
    }
    const application = await ctx.db.insert("creatorApplications", {
      creatorId: creator._id,
      campaignId: args.campaign,
      appId: campaign.appId,
      status: "pending",
      message: args.additionalInfo || "",
      links: args.links,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.founderEmail.sendNewApplicationEmail,
      {
        campaignName: campaign.name,
        campaignId: campaign._id,
        creatorName: userInfo.name as string,
        message: args.additionalInfo || "",
        links: [],
        creatorStats: [],
        founderEmails,
      },
    );

    await ctx.scheduler.runAfter(
      0,
      internal.node.ai_evaluateCreatorApplication,
      {
        applicationId: application,
      },
    );

    return application;
  },
});

export const rejectApplication = mutation({
  args: {
    applicationId: v.id("creatorApplications"),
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

    const app = await ctx.db.get(application.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    const creator = await ctx.db.get(application.creatorId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorInfo = await ctx.db.get(creator.userId);

    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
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
      status: "rejected",
      respondedAt: Date.now(),
      rejectionReason: args.rejectionReason,
    });

    await ctx.db.insert("notifications", {
      userId: creator.userId,
      message: `Your application to partner with ${app.name} has been rejected`,
      redirectTo: `${process.env.SITE_URL}/dashboard/partnerships`,
      isRead: false,
      creatorId: application.creatorId,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.creatorEmail.sendApplicationRejectedEmail,
      {
        email: creatorInfo.email as string,
        appName: app.name,
        rejectionReason: args.rejectionReason,
      },
    );

    return updatedApplication;
  },
});

export const getApplicationForCampaign = query({
  args: {
    campaignId: v.optional(v.id("campaigns")),
  },
  handler: async (ctx, args) => {
    if (!args.campaignId) {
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
      .withIndex("by_campaign_and_creator", (q) =>
        q
          .eq("campaignId", args.campaignId as Id<"campaigns">)
          .eq("creatorId", creator._id),
      )
      .first();

    return application;
  },
});

export const getApplicationAndContractForCampaign = query({
  args: {
    campaignId: v.optional(v.id("campaigns")),
  },
  handler: async (ctx, args) => {
    if (!args.campaignId) {
      return { applications: [], contract: null, canReapply: true };
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      return { applications: [], contract: null, canReapply: true };
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      return { applications: [], contract: null, canReapply: true };
    }

    // Get ALL applications for this campaign and creator, ordered by most recent first
    const applications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_campaign_and_creator", (q) =>
        q
          .eq("campaignId", args.campaignId as Id<"campaigns">)
          .eq("creatorId", creator._id),
      )
      .order("desc")
      .collect();

    const existingContract = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign_and_creator", (q) =>
        q
          .eq("campaignId", args.campaignId as Id<"campaigns">)
          .eq("creatorId", creator._id),
      )
      .order("desc")
      .first();

    // Determine if user can reapply based on contract status AND application status
    const hasPendingApplication = applications.some(
      (app) => app.status === "pending",
    );
    const canReapply =
      !hasPendingApplication &&
      (!existingContract ||
        (existingContract.status !== "active" &&
          existingContract.status !== "pendingApproval"));

    return {
      applications,
      contract: existingContract,
      canReapply,
    };
  },
});

// Internal query to get creator application for AI evaluation
export const getCreatorApplicationInternal = internalQuery({
  args: {
    applicationId: v.id("creatorApplications"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.applicationId);
  },
});

// Internal mutation to update AI analysis
export const updateCreatorApplicationAiAnalysis = internalMutation({
  args: {
    applicationId: v.id("creatorApplications"),
    aiAnalysis: v.object({
      score: v.number(),
      notes: v.string(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.applicationId, {
      aiAnalysis: args.aiAnalysis,
    });
  },
});

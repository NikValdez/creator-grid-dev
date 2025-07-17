import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";

import { paginationOptsValidator } from "convex/server";

export const getChatMessages = query({
  args: {
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    creatorId: v.id("creators"),
    campaignId: v.id("campaigns"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const isAuthorized = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType,
        campaignId: args.campaignId,
      },
    );

    if (!isAuthorized) {
      throw new ConvexError("Unauthorized");
    }

    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaignId).eq("creatorId", args.creatorId),
      )
      .paginate(args.paginationOpts);

    return messages;
  },
});

export const sendMessage = mutation({
  args: {
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    creatorId: v.id("creators"),
    campaignId: v.id("campaigns"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const founderOrCreatorId = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        accountType: args.accountType,
        campaignId: args.campaignId,
      },
    );

    if (!founderOrCreatorId) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }
    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }
    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }
    const creatorInfo = await ctx.db.get(creator.userId);
    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
    }

    // Get the partnership contract
    const partnershipContract = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaignId).eq("creatorId", args.creatorId),
      )
      .order("desc")
      .first();

    if (!partnershipContract) {
      throw new ConvexError("Partnership contract not found");
    }

    // Get the last message sent in this chat
    const lastMessage = await ctx.db
      .query("chatMessages")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaignId).eq("creatorId", args.creatorId),
      )
      .order("desc")
      .first();

    await ctx.db.insert("chatMessages", {
      creatorId: args.creatorId,
      campaignId: args.campaignId,
      appId: campaign.appId,
      senderId: founderOrCreatorId,
      message: args.message,
    });

    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", campaign.appId))
      .collect();

    if (args.accountType === "creator") {
      for (const founder of founders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `You have a new chat message from ${creatorInfo.name}`,
          redirectTo: `${process.env.SITE_URL}/creators/${args.creatorId}`,
          isRead: false,
          campaignId: args.campaignId,
          appId: campaign.appId,
        });
      }
    } else {
      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `You have a new chat message from ${app.name}`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${partnershipContract._id}`,
        isRead: false,
        creatorId: args.creatorId,
      });
    }

    // If there was a message in the last 10 minutes, skip sending email notification
    if (
      lastMessage &&
      Date.now() - lastMessage._creationTime < 10 * 60 * 1000
    ) {
      return;
    }

    if (args.accountType === "founder") {
      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.creatorEmail.sendCreatorChatNotificationEmail,
        {
          appName: app.name,
          message: args.message,
          hasMedia: false,
          email: creatorInfo.email as string,
          contractId: partnershipContract._id,
        },
      );
    } else {
      const founderEmails = [];
      for (const founder of founders) {
        const founderInfo = await ctx.db.get(founder.userId);
        if (founderInfo) {
          if (founderInfo.email) {
            founderEmails.push(founderInfo.email as string);
          }
        }
      }
      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.founderEmail.sendFounderChatNotificationEmail,
        {
          appName: app.name,
          creatorName: creatorInfo.name as string,
          message: args.message,
          hasMedia: false,
          contractId: partnershipContract._id,
          founderEmails,
        },
      );
    }
  },
});

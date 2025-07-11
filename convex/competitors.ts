import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { api } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";

export const addCompetitorVideos = mutation({
  args: {
    appId: v.id("apps"),
    campaignIds: v.array(v.id("campaigns")),
    videos: v.array(
      v.object({
        videoUrl: v.string(),
        title: v.optional(v.string()),
        platform: v.optional(v.string()),
        views: v.optional(v.number()),
        likes: v.optional(v.number()),
        comments: v.optional(v.number()),
        userHandle: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a founder of this app
    const appFounder = await ctx.runQuery(api.apps.checkAppFounder, {
      userId,
      appId: args.appId,
    });

    if (!appFounder) {
      throw new ConvexError(
        "You are not authorized to add competitor videos to this app",
      );
    }

    // Verify all campaigns belong to this app
    for (const campaignId of args.campaignIds) {
      const campaign = await ctx.db.get(campaignId);
      if (!campaign || campaign.appId !== args.appId) {
        throw new ConvexError(
          `Campaign ${campaignId} does not belong to this app`,
        );
      }
    }

    // Add videos to appCompetitorVideos table
    for (const video of args.videos) {
      // Check if video already exists
      const existingVideo = await ctx.db
        .query("appCompetitorVideos")
        .withIndex("by_app", (q) => q.eq("appId", args.appId))
        .filter((q) => q.eq(q.field("videoUrl"), video.videoUrl))
        .first();

      if (existingVideo) {
        // Update existing video to include new campaigns
        const updatedCampaignIds = Array.from(
          new Set([...existingVideo.campaignIds, ...args.campaignIds]),
        );
        await ctx.db.patch(existingVideo._id, {
          campaignIds: updatedCampaignIds,
        });
      } else {
        // Create new video entry
        await ctx.db.insert("appCompetitorVideos", {
          appId: args.appId,
          campaignIds: args.campaignIds,
          videoUrl: video.videoUrl,
        });
      }
    }
  },
});

export const removeCompetitorVideos = mutation({
  args: {
    appId: v.id("apps"),
    videoUrls: v.array(v.string()),
    campaignIds: v.optional(v.array(v.id("campaigns"))), // if provided, remove only from these campaigns
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a founder of this app
    const appFounder = await ctx.runQuery(api.apps.checkAppFounder, {
      userId,
      appId: args.appId,
    });

    if (!appFounder) {
      throw new ConvexError(
        "You are not authorized to remove competitor videos from this app",
      );
    }

    for (const videoUrl of args.videoUrls) {
      const competitorVideo = await ctx.db
        .query("appCompetitorVideos")
        .withIndex("by_app", (q) => q.eq("appId", args.appId))
        .filter((q) => q.eq(q.field("videoUrl"), videoUrl))
        .first();

      if (competitorVideo) {
        if (args.campaignIds && args.campaignIds.length > 0) {
          // Remove from specific campaigns only
          const updatedCampaignIds = competitorVideo.campaignIds.filter(
            (id) => !(args.campaignIds && args.campaignIds.includes(id)),
          );

          if (updatedCampaignIds.length === 0) {
            // If no campaigns left, delete the entire record
            await ctx.db.delete(competitorVideo._id);
          } else {
            // Update with remaining campaigns
            await ctx.db.patch(competitorVideo._id, {
              campaignIds: updatedCampaignIds,
            });
          }
        } else {
          // Remove from all campaigns (delete entirely)
          await ctx.db.delete(competitorVideo._id);
        }
      }
    }
  },
});

export const getSavedCompetitorVideoUrls = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a founder of this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError(
        "You are not authorized to view competitor videos for this app",
      );
    }

    const competitorVideos = await ctx.db
      .query("appCompetitorVideos")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    // Return a map of videoUrl -> campaign info
    const savedVideos: Record<
      string,
      { campaignIds: Id<"campaigns">[]; recordId: Id<"appCompetitorVideos"> }
    > = {};

    for (const video of competitorVideos) {
      savedVideos[video.videoUrl] = {
        campaignIds: video.campaignIds,
        recordId: video._id,
      };
    }

    return savedVideos;
  },
});

export const getCompetitorVideos = query({
  args: {
    appId: v.id("apps"),
    campaignId: v.optional(v.id("campaigns")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a founder of this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError(
        "You are not authorized to view competitor videos for this app",
      );
    }

    let competitorVideos = await ctx.db
      .query("appCompetitorVideos")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    // If campaignId is provided, filter videos that include this campaign
    if (args.campaignId) {
      competitorVideos = competitorVideos.filter((video) =>
        video.campaignIds.includes(args.campaignId as Id<"campaigns">),
      );
    }

    return competitorVideos;
  },
});

export const getCompetitorVideosForCreator = query({
  args: {},
  handler: async (ctx, _) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get the creator
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Get all active creator contracts with campaigns
    const activeContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", "active"),
      )
      .collect();

    if (activeContracts.length === 0) {
      return [];
    }

    // Get unique campaign IDs and their associated apps
    const campaignData = await Promise.all(
      activeContracts.map(async (contract) => {
        const campaign = await ctx.db.get(contract.campaignId);
        return campaign;
      }),
    );

    // Group campaigns by app ID
    const appToCampaigns = new Map<Id<"apps">, Id<"campaigns">[]>();
    campaignData.forEach((campaign) => {
      if (!campaign) return;
      const existing = appToCampaigns.get(campaign.appId) || [];
      appToCampaigns.set(campaign.appId, [...existing, campaign._id]);
    });

    // Query competitor videos by app, then filter by relevant campaigns
    const competitorVideos = await Promise.all(
      Array.from(appToCampaigns.entries()).map(async ([appId, campaigns]) => {
        const videos = await ctx.db
          .query("appCompetitorVideos")
          .withIndex("by_app", (q) => q.eq("appId", appId))
          .collect();

        return videos.filter((video) =>
          video.campaignIds.some((id) => campaigns.includes(id)),
        );
      }),
    );

    // Flatten and add campaign info
    const videosWithCampaignInfo = await Promise.all(
      competitorVideos.flat().map(async (video) => {
        const relevantCampaigns = await Promise.all(
          video.campaignIds
            .filter((id) => campaignData.some((c) => c?._id === id))
            .map(async (campaignId) => {
              const campaign = await ctx.db.get(campaignId);
              if (campaign) {
                const app = await ctx.db.get(campaign.appId);
                return { ...campaign, app };
              }
              return null;
            }),
        );

        return {
          ...video,
          campaigns: relevantCampaigns.filter(
            (c): c is NonNullable<typeof c> => c !== null,
          ),
        };
      }),
    );

    return videosWithCampaignInfo.filter((video) => video.campaigns.length > 0);
  },
});

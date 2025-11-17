import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { api, internal } from "./_generated/api";
import { calculateVideoEarnings, normalizeVideoUrl } from "./helpers";
import {
  getContractVideoStatus,
  getFirstReviewStage,
} from "./videoApprovalHelpers";

import { getAuthUserId } from "@convex-dev/auth/server";

export const getCreatorVideoInternal = internalQuery({
  args: {
    url: v.optional(v.string()),
    creatorId: v.optional(v.id("creators")),
    contractVideoId: v.optional(v.id("contractVideos")),
  },
  handler: async (ctx, args) => {
    if (args.contractVideoId) {
      return await ctx.db.get(args.contractVideoId);
    } else {
      if (!args.url || !args.creatorId) {
        throw new Error("URL and creator ID are required");
      }
      return await ctx.db
        .query("contractVideos")
        .withIndex("by_url_and_creator", (q) =>
          q
            .eq("url", args.url as string)
            .eq("creatorId", args.creatorId as Id<"creators">),
        )
        .first();
    }
  },
});

export const getVideosByCampaignId = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args): Promise<Doc<"contractVideos">[]> => {
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    const videos: Doc<"contractVideos">[] = [];
    for (const contract of contracts) {
      const contractVideos = await ctx.runQuery(
        internal.videos.getVideosByContractId,
        {
          contractId: contract._id,
        },
      );
      videos.push(...contractVideos);
    }

    return videos;
  },
});

export const getVideosByContractId = internalQuery({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();
  },
});

export const addPartnershipVideo = action({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
    videoProjectId: v.optional(v.id("creatorVideoProjects")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    // If videoProjectId is provided, validate the project
    if (args.videoProjectId) {
      const project = await ctx.runQuery(
        internal.creator_internal_videos.getVideoProjectInternal,
        {
          projectId: args.videoProjectId,
        },
      );

      if (!project || project.contractId !== args.contractId) {
        throw new ConvexError(
          "Project not found or doesn't belong to this contract",
        );
      }

      if (project.contractVideoId) {
        throw new ConvexError("Project is already linked to a published video");
      }

      // Verify the project has an approved version
      const latestVersion = await ctx.runQuery(
        internal.creator_internal_videos.getLatestVideoVersionInternal,
        {
          projectId: args.videoProjectId,
        },
      );

      if (!latestVersion || latestVersion.status !== "approved") {
        throw new ConvexError("Project doesn't have an approved version");
      }
    }

    // First resolve any URL redirects (especially for TikTok short URLs)
    const resolvedUrl = await ctx.runAction(
      internal.helpers.resolveUrlRedirects,
      {
        url: args.url,
      },
    );

    // Then normalize the resolved URL to handle different variations of the same video
    const normalizedUrl = normalizeVideoUrl(resolvedUrl);

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: partnership.campaignId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // If campaign has a prizePool (budget cap), check if budget is exhausted
    if (campaign.prizePool) {
      // Get all approved videos for this campaign
      const allCampaignVideos = await ctx.runQuery(
        internal.videos.getVideosByCampaignId,
        {
          campaignId: partnership.campaignId,
        },
      );

      // Calculate total earnings from approved videos
      const totalEarnings = allCampaignVideos
        .filter((v) => v.status === "approved")
        .reduce((sum, v) => sum + (v.earnings || 0), 0);

      // If total earnings have reached or exceeded the budget cap, prevent new videos
      if (totalEarnings >= campaign.prizePool) {
        throw new ConvexError(
          `Campaign budget cap of $${campaign.prizePool.toLocaleString()} has been reached. No new videos can be added to this campaign.`,
        );
      }
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: partnership.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to add a video to this partnership",
      );
    }

    if (partnership.status !== "active") {
      throw new ConvexError("Partnership is not active");
    }

    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: normalizedUrl,
        creatorId: creator.id,
      },
    );

    if (existingVideo) {
      throw new ConvexError("Video with this url already exists");
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: normalizedUrl,
      creatorId: creator.id,
    });

    if (!stats) {
      throw new ConvexError(
        "Could not get video stats, please try reconnecting your social account",
      );
    }

    if (stats.postDate < partnership.startDate) {
      throw new ConvexError("Video was posted before the partnership started");
    }

    if (stats.postDate && process.env.NODE_ENVIRONMENT === "production") {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      if (stats.postDate < sevenDaysAgo) {
        throw new ConvexError(
          "Video was posted more than 7 days ago, you can't add it to this campaign",
        );
      }
    }

    // Check if the video platform is allowed for this campaign
    if (campaign.allowedChannels && campaign.allowedChannels.length > 0) {
      if (
        !campaign.allowedChannels.includes(
          stats.platform as
            | "tiktok"
            | "youtube"
            | "youtube-shorts"
            | "instagram",
        )
      ) {
        throw new ConvexError(
          `Videos from ${stats.platform} are not allowed for this campaign. Allowed platforms: ${campaign.allowedChannels.join(", ")}`,
        );
      }
    }

    // since this is per video, we handle the total views cpm + base monthly fee in another function
    const earnings = calculateVideoEarnings(partnership, stats);

    // Determine the initial status based on campaign review requirements
    const firstStage = getFirstReviewStage(campaign);
    let initialStatus: Doc<"contractVideos">["status"];

    // If linking an approved video project, approve immediately (skip review)
    if (args.videoProjectId) {
      initialStatus = "approved";
    } else if (firstStage === "none") {
      // No review required, approve immediately
      initialStatus = "approved";
    } else {
      // Move to first review stage
      initialStatus = getContractVideoStatus(firstStage, "reviewing");
    }

    const contractVideoId: Id<"contractVideos"> = await ctx.runMutation(
      internal.videos.createUpdateVideoStats,
      {
        contractId: args.contractId,
        appId: partnership.appId,
        url: normalizedUrl,
        creatorId: creator.id,
        title: stats.title,
        postDate: stats.postDate,
        status: initialStatus as
          | "ai_reviewing"
          | "ai_approved"
          | "ai_rejected"
          | "team_reviewing"
          | "team_rejected"
          | "brand_reviewing"
          | "approved"
          | "rejected"
          | undefined,
        platform: stats.platform,
        views: stats.views,
        likes: stats.likes,
        shares: stats.shares,
        bookmarks: stats.bookmarks,
        comments: stats.comments,
        earnings: earnings,
      },
    );

    // Link the project to the newly created contract video if videoProjectId is provided
    if (args.videoProjectId) {
      await ctx.runMutation(
        internal.creator_internal_videos.linkProjectToContractVideoInternal,
        {
          projectId: args.videoProjectId,
          contractVideoId: contractVideoId,
        },
      );
    }

    // If AI review is the first stage, trigger AI review (skip if linking approved project)
    if (firstStage === "ai" && !args.videoProjectId) {
      await ctx.scheduler.runAfter(0, internal.node.ai_reviewVideo, {
        url: normalizedUrl,
        creatorId: creator.id,
      });
    }

    return contractVideoId;
  },
});

export const addPartnershipVideoInternal = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    // First resolve any URL redirects (especially for TikTok short URLs)
    const resolvedUrl = await ctx.runAction(
      internal.helpers.resolveUrlRedirects,
      {
        url: args.url,
      },
    );

    // Then normalize the resolved URL to handle different variations of the same video
    const normalizedUrl = normalizeVideoUrl(resolvedUrl);

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: partnership.campaignId,
      },
    );

    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // If campaign has a prizePool (budget cap), check if budget is exhausted
    if (campaign.prizePool) {
      // Get all approved videos for this campaign
      const allCampaignVideos = await ctx.runQuery(
        internal.videos.getVideosByCampaignId,
        {
          campaignId: partnership.campaignId,
        },
      );

      // Calculate total earnings from approved videos
      const totalEarnings = allCampaignVideos
        .filter((v) => v.status === "approved")
        .reduce((sum, v) => sum + (v.earnings || 0), 0);

      // If total earnings have reached or exceeded the budget cap, prevent new videos
      if (totalEarnings >= campaign.prizePool) {
        throw new ConvexError(
          `Campaign budget cap of $${campaign.prizePool.toLocaleString()} has been reached. No new videos can be added to this campaign.`,
        );
      }
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: partnership.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (partnership.status !== "active") {
      throw new ConvexError("Partnership is not active");
    }

    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: normalizedUrl,
        creatorId: creator.id,
      },
    );

    if (existingVideo) {
      throw new ConvexError("Video with this url already exists");
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: normalizedUrl,
      creatorId: creator.id,
    });

    if (!stats) {
      throw new ConvexError(
        "Could not get video stats, please try reconnecting your social account",
      );
    }

    if (stats.postDate < partnership.startDate) {
      throw new ConvexError("Video was posted before the partnership started");
    }

    if (stats.postDate) {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      if (stats.postDate < sevenDaysAgo) {
        throw new ConvexError(
          "Video was posted more than 7 days ago, you can't add it to this campaign",
        );
      }
    }

    // Check if the video platform is allowed for this campaign
    if (campaign.allowedChannels && campaign.allowedChannels.length > 0) {
      if (
        !campaign.allowedChannels.includes(
          stats.platform as
            | "tiktok"
            | "youtube"
            | "youtube-shorts"
            | "instagram",
        )
      ) {
        throw new ConvexError(
          `Videos from ${stats.platform} are not allowed for this campaign. Allowed platforms: ${campaign.allowedChannels.join(", ")}`,
        );
      }
    }

    // since this is per video, we handle the total views cpm + base monthly fee in another function
    const earnings = calculateVideoEarnings(partnership, stats);

    // Determine the initial status based on campaign review requirements
    const firstStage = getFirstReviewStage(campaign);
    let initialStatus: Doc<"contractVideos">["status"];

    if (firstStage === "none") {
      // No review required, approve immediately
      initialStatus = "approved";
    } else {
      // Move to first review stage
      initialStatus = getContractVideoStatus(firstStage, "reviewing");
    }

    const contractVideoId: Id<"contractVideos"> = await ctx.runMutation(
      internal.videos.createUpdateVideoStats,
      {
        contractId: args.contractId,
        appId: partnership.appId,
        url: normalizedUrl,
        creatorId: creator.id,
        title: stats.title,
        postDate: stats.postDate,
        status: initialStatus as
          | "ai_reviewing"
          | "ai_approved"
          | "ai_rejected"
          | "team_reviewing"
          | "team_rejected"
          | "brand_reviewing"
          | "approved"
          | "rejected"
          | undefined,
        platform: stats.platform,
        views: stats.views,
        likes: stats.likes,
        shares: stats.shares,
        bookmarks: stats.bookmarks,
        comments: stats.comments,
        earnings: earnings,
      },
    );

    // If AI review is the first stage, trigger AI review
    if (firstStage === "ai") {
      await ctx.scheduler.runAfter(0, internal.node.ai_reviewVideo, {
        url: normalizedUrl,
        creatorId: creator.id,
      });
    }

    return contractVideoId;
  },
});

export const createUpdateVideoStats = internalMutation({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
    contractId: v.optional(v.id("creatorContracts")),
    appId: v.optional(v.id("apps")),
    status: v.optional(
      v.union(
        v.literal("ai_reviewing"),
        v.literal("ai_approved"),
        v.literal("ai_rejected"),
        v.literal("team_reviewing"),
        v.literal("team_rejected"),
        v.literal("brand_reviewing"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),
    rejectionReason: v.optional(v.string()),
    // Video details
    title: v.optional(v.string()),
    postDate: v.optional(v.number()),
    platform: v.optional(v.string()),
    views: v.optional(v.number()),
    likes: v.optional(v.number()),
    shares: v.optional(v.number()),
    bookmarks: v.optional(v.number()),
    comments: v.optional(v.number()),
    earnings: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db
      .query("contractVideos")
      .withIndex("by_url_and_creator", (q) =>
        q.eq("url", args.url).eq("creatorId", args.creatorId),
      )
      .first();

    let contractVideoId = video?._id;

    if (!video) {
      if (!args.contractId || !args.appId) {
        throw new Error("Contract ID and App ID are required");
      }
      const newVideoId = await ctx.db.insert("contractVideos", {
        contractId: args.contractId,
        creatorId: args.creatorId,
        appId: args.appId,
        postDate: args.postDate,
        title: args.title,
        status: args.status,
        platform: args.platform,
        views: args.views,
        likes: args.likes,
        shares: args.shares ?? undefined,
        bookmarks: args.bookmarks ?? undefined,
        comments: args.comments,
        url: args.url,
        earnings: args.earnings,
        lastUpdated: Date.now(),
      });

      contractVideoId = newVideoId;
    } else {
      if (args.status === "rejected" && args.rejectionReason) {
        // send email + notifications to founders
        const appFounders = await ctx.db
          .query("appFounders")
          .withIndex("by_app", (q) => q.eq("appId", video.appId))
          .collect();

        // Get app and creator information for notifications
        const app = await ctx.db.get(video.appId);
        const creator = await ctx.db.get(video.creatorId);
        const contract = await ctx.db.get(video.contractId);

        if (app && creator && contract) {
          const creatorUser = await ctx.db.get(creator.userId);

          if (creatorUser) {
            // Collect founder emails and send notifications
            const founderEmails: string[] = [];

            const campaign = await ctx.db.get(contract.campaignId);
            if (!campaign) {
              throw new ConvexError("Campaign not found");
            }
            if (!campaign.teamVideoReviewRequired) {
              for (const founder of appFounders) {
                // Send in-app notification
                await ctx.db.insert("notifications", {
                  userId: founder.userId,
                  message: `A video by ${creatorUser.name} has been rejected by AI review for ${campaign?.name ?? "your campaign"}`,
                  redirectTo: `${process.env.SITE_URL}/dashboard`,
                  isRead: false,
                  appId: video.appId,
                });

                // Collect founder email for email notification
                const founderUser = await ctx.db.get(founder.userId);
                if (founderUser?.email) {
                  founderEmails.push(founderUser.email as string);
                }
              }
            }

            // Send email notification to all founders
            if (founderEmails.length > 0 && !campaign.teamVideoReviewRequired) {
              await ctx.scheduler.runAfter(
                0,
                internal.email.templates.founderEmail.sendVideoRejectionEmail,
                {
                  appName: app.name,
                  creatorName: creatorUser.name ?? "Unknown Creator",
                  videoTitle: video.title ?? "Untitled Video",
                  videoUrl: video.url,
                  platform: video.platform ?? "Unknown Platform",
                  rejectionReason: args.rejectionReason,
                  contractId: video.contractId,
                  founderEmails,
                },
              );
            }
          }
        }
      }

      await ctx.db.patch(video._id, {
        title: args.title ?? video.title,
        postDate: args.postDate ?? video.postDate,
        status: args.status ?? video.status,
        rejectionReason: args.rejectionReason ?? video.rejectionReason,
        platform: args.platform ?? video.platform,
        views: args.views ?? video.views,
        likes: args.likes ?? video.likes,
        comments: args.comments ?? video.comments,
        shares: args.shares ?? video.shares,
        bookmarks: args.bookmarks ?? video.bookmarks,
        earnings: args.earnings ?? video.earnings,
        lastUpdated: Date.now(),
      });
    }

    // Also update analytics data
    await ctx.runMutation(internal.analytics.updateContractVideoAnalytics, {
      contractVideoId: contractVideoId as Id<"contractVideos">,
    });

    return contractVideoId as Id<"contractVideos">;
  },
});

export const updateVideoStats = internalAction({
  args: {
    contractVideoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    const video = await ctx.runQuery(internal.videos.getCreatorVideoInternal, {
      contractVideoId: args.contractVideoId,
    });

    if (!video) {
      throw new Error("Video not found");
    }

    if (video.postDate) {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      if (video.postDate < sevenDaysAgo) {
        console.log("Video is older than 7 days, skipping stats update");
        return;
      }
    }

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: video.contractId,
      },
    );

    if (!partnership) {
      throw new Error("Partnership not found");
    }

    // Check if the campaign has a budget cap (prizePool)
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: partnership.campaignId,
      },
    );

    if (!campaign) {
      throw new Error("Campaign not found");
    }

    // If campaign has a prizePool (budget cap), check if budget is exhausted
    if (campaign.prizePool) {
      // Get all approved videos for this campaign
      const allCampaignVideos = await ctx.runQuery(
        internal.videos.getVideosByCampaignId,
        {
          campaignId: partnership.campaignId,
        },
      );

      // Calculate total earnings from approved videos
      const totalEarnings = allCampaignVideos
        .filter((v) => v.status === "approved")
        .reduce((sum, v) => sum + (v.earnings || 0), 0);

      // If total earnings have reached or exceeded the budget cap, freeze updates
      if (totalEarnings >= campaign.prizePool) {
        console.log(
          `Campaign budget cap of $${campaign.prizePool} has been reached (total earnings: $${totalEarnings}). Video stats updates are frozen.`,
        );
        return;
      }
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: video.url,
      creatorId: video.creatorId,
    });

    if (!stats) {
      throw new Error(
        "Could not get video stats, please try reconnecting your social account",
      );
    }

    if (!partnership.endDate) {
      throw new Error("Contract end date not found");
    }

    // Calculate days since contract ended
    const daysSinceContractEnded = Math.floor(
      (Date.now() - (partnership.endDate + 24 * 60 * 60 * 1000)) /
        (1000 * 60 * 60 * 24),
    );

    console.log(`Contract has ended ${daysSinceContractEnded} days ago`);
    // If we've passed the cutoff period, return early since earnings are finalized
    if (daysSinceContractEnded > (partnership.cpmRate?.cutoffPeriod ?? 0)) {
      console.log(
        "The cutoff period of ",
        partnership.cpmRate?.cutoffPeriod ?? 0,
        "days has been reached, skipping video update",
      );
      return;
    }

    const earnings = calculateVideoEarnings(partnership, stats);

    await ctx.runMutation(internal.videos.createUpdateVideoStats, {
      url: video.url,
      creatorId: video.creatorId,
      contractId: video.contractId,
      appId: video.appId,
      title: stats.title ?? video.title,
      postDate: stats.postDate ?? video.postDate,
      platform: stats.platform ?? video.platform,
      views: stats.views ?? video.views,
      likes: stats.likes ?? video.likes,
      shares: stats.shares ?? video.shares,
      bookmarks: stats.bookmarks ?? video.bookmarks,
      comments: stats.comments ?? video.comments,
      earnings: earnings ?? video.earnings,
    });
  },
});

export const updateVideoDownloadUrl = internalMutation({
  args: {
    contractVideoId: v.id("contractVideos"),
    downloadUrl: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.contractVideoId, {
      downloadUrl: args.downloadUrl,
    });
  },
});

export const startTrackingVideos = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByUserId, {
      userId: userId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const contract = await ctx.db.get(args.contractId);

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    if (contract.creatorId !== creator._id) {
      throw new ConvexError(
        "You are not authorized to start tracking videos for this contract",
      );
    }

    if (contract.status !== "active") {
      throw new ConvexError("Contract is not active or has ended");
    }

    const creatorAuthAccount = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    if (!creatorAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    const platformAuthAccount = creatorAuthAccount[args.platform]?.find(
      (account) => account.handle === args.handle,
    );

    if (!platformAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    if (platformAuthAccount.trackAutomatically?.includes(args.contractId)) {
      throw new ConvexError("You are already tracking videos for this account");
    }

    const newCreatorAuthPlatformAccounts =
      creatorAuthAccount[args.platform]?.map((account) => {
        if (account.handle === args.handle) {
          return {
            ...account,
            trackAutomatically: [
              ...(account.trackAutomatically ?? []),
              args.contractId,
            ],
          };
        }
        return account;
      }) ?? [];

    await ctx.db.patch(creatorAuthAccount._id, {
      [args.platform]: newCreatorAuthPlatformAccounts,
    });

    await ctx.scheduler.runAfter(2000, internal.socials.autoTrackSocials, {
      userId: userId,
    });
  },
});

export const stopTrackingVideos = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByUserId, {
      userId: userId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const contract = await ctx.db.get(args.contractId);

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    if (contract.creatorId !== creator._id) {
      throw new ConvexError(
        "You are not authorized to stop tracking videos for this contract",
      );
    }

    const creatorAuthAccount = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    if (!creatorAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    const platformAuthAccount = creatorAuthAccount[args.platform]?.find(
      (account) => account.handle === args.handle,
    );

    if (!platformAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    if (!platformAuthAccount.trackAutomatically?.includes(args.contractId)) {
      throw new ConvexError(
        "You are not currently tracking videos for this account",
      );
    }

    const newCreatorAuthPlatformAccounts =
      creatorAuthAccount[args.platform]?.map((account) => {
        if (account.handle === args.handle) {
          return {
            ...account,
            trackAutomatically: (account.trackAutomatically ?? []).filter(
              (id) => id !== args.contractId,
            ),
          };
        }
        return account;
      }) ?? [];

    await ctx.db.patch(creatorAuthAccount._id, {
      [args.platform]: newCreatorAuthPlatformAccounts,
    });
  },
});

export const stopTrackingVideosInternal = internalMutation({
  args: {
    contractId: v.id("creatorContracts"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get(args.contractId);

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const creator = await ctx.db.get(contract.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorAuthAccount = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    if (!creatorAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    const platformAuthAccount = creatorAuthAccount[args.platform]?.find(
      (account) => account.handle === args.handle,
    );

    if (!platformAuthAccount) {
      throw new ConvexError("Creator auth account not found");
    }

    if (!platformAuthAccount.trackAutomatically?.includes(args.contractId)) {
      throw new ConvexError(
        "You are not currently tracking videos for this account",
      );
    }

    const newCreatorAuthPlatformAccounts =
      creatorAuthAccount[args.platform]?.map((account) => {
        if (account.handle === args.handle) {
          return {
            ...account,
            trackAutomatically: (account.trackAutomatically ?? []).filter(
              (id) => id !== args.contractId,
            ),
          };
        }
        return account;
      }) ?? [];

    await ctx.db.patch(creatorAuthAccount._id, {
      [args.platform]: newCreatorAuthPlatformAccounts,
    });
  },
});

export const getVideosForCampaign = query({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const contractWithApp = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign_and_creator", (q) =>
        q.eq("campaignId", args.campaignId).eq("creatorId", creator._id),
      )
      .order("desc")
      .collect();

    if (
      !contractWithApp.length ||
      !contractWithApp.find((c) => c.status === "active")
    ) {
      throw new ConvexError("No active contracts found");
    }

    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    const videos: Doc<"contractVideos">[] = [];
    for (const contract of contracts) {
      const contractVideos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract_and_status", (q) =>
          q.eq("contractId", contract._id).eq("status", "approved"),
        )
        .collect();
      videos.push(...contractVideos);
    }

    return videos;
  },
});

export const getCreatorPublishedVideosByContract = query({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();

    // Filter out rejected videos for earnings calculations
    return videos.filter(
      (video) => video.status === "approved" || !video.status,
    );
  },
});

export const hasPublishedVideos = query({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const video = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .first();

    return !!video;
  },
});

export const getApprovedUnlinkedVideoProjects = query({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Check if user is creator for this contract
    const creator = await ctx.db.get(contract.creatorId);
    if (!creator || creator.userId !== user) {
      throw new ConvexError("Unauthorized - not the creator for this contract");
    }

    // Get video projects for this contract that don't have a contractVideoId
    const videoProjects = await ctx.db
      .query("creatorVideoProjects")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .filter((q) => q.eq(q.field("contractVideoId"), undefined))
      .collect();

    const approvedUnlinkedProjects = [];

    for (const project of videoProjects) {
      // Get the latest version for each project
      const latestVersion = await ctx.db
        .query("creatorVideoVersion")
        .withIndex("by_project", (q) => q.eq("projectId", project._id))
        .order("desc")
        .first();

      // Only include projects with approved latest version
      if (latestVersion && latestVersion.status === "approved") {
        approvedUnlinkedProjects.push({
          _id: project._id,
          title: project.title,
          latestVersionId: latestVersion._id,
          _creationTime: project._creationTime,
        });
      }
    }

    return approvedUnlinkedProjects;
  },
});

export const linkVideoProjectToContractVideo = mutation({
  args: {
    projectId: v.id("creatorVideoProjects"),
    contractVideoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new ConvexError("User not found");
    }

    const project = await ctx.db.get(args.projectId);

    if (!project) {
      throw new ConvexError("Project not found");
    }

    const contract = await ctx.db.get(project.contractId);

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("You are not an app founder");
    }

    await ctx.db.patch(args.projectId, {
      contractVideoId: args.contractVideoId,
    });
  },
});

export const contestVideoDecision = mutation({
  args: {
    videoId: v.id("contractVideos"),
    contestReason: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const video = await ctx.db.get(args.videoId);
    if (!video) {
      throw new ConvexError("Video not found");
    }

    // Verify the user is the creator of this video
    const creator = await ctx.db.get(video.creatorId);
    if (!creator || creator.userId !== userId) {
      throw new ConvexError(
        "Unauthorized - only the video creator can contest this decision",
      );
    }

    // Only allow contesting rejected videos that haven't been manually reviewed
    if (video.status !== "rejected") {
      throw new ConvexError("Only rejected videos can be contested");
    }

    if (video.manualReviewReason) {
      throw new ConvexError(
        "Videos that have been manually reviewed cannot be contested again",
      );
    }

    // Update video status to brand_reviewing and store contest reason
    // Founders will manually review the contested video
    await ctx.db.patch(args.videoId, {
      status: "brand_reviewing",
      contestReason: args.contestReason,
      lastUpdated: Date.now(),
    });

    // Notify founders about the contest
    const contract = await ctx.db.get(video.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const creatorUser = await ctx.db.get(creator.userId);
    if (!creatorUser) {
      throw new ConvexError("Creator user not found");
    }

    // Get all founder emails for this app
    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    // Collect founder emails for email notifications
    const founderEmails: string[] = [];

    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }
    if (!campaign.teamVideoReviewRequired) {
      for (const founder of founders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `${creatorUser.name} has contested a video rejection for ${app.name}`,
          redirectTo: `${process.env.SITE_URL}/dashboard`,
          isRead: false,
          appId: contract.appId,
        });

        // Collect founder email for email notification
        const founderUser = await ctx.db.get(founder.userId);
        if (founderUser?.email) {
          founderEmails.push(founderUser.email as string);
        }
      }
    }

    // Send email notification to all founders
    if (founderEmails.length > 0 && !campaign.teamVideoReviewRequired) {
      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.founderEmail.sendVideoContestEmail,
        {
          appName: app.name,
          creatorName: creatorUser.name ?? "Unknown Creator",
          videoTitle: video.title ?? "Untitled Video",
          videoUrl: video.url,
          platform: video.platform ?? "Unknown Platform",
          originalRejectionReason:
            video.rejectionReason ?? "No reason provided",
          contestReason: args.contestReason,
          contractId: video.contractId,
          founderEmails,
        },
      );
    }

    return { success: true };
  },
});

export const manualReviewVideoDecision = mutation({
  args: {
    videoId: v.id("contractVideos"),
    decision: v.union(v.literal("approved"), v.literal("rejected")),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const video = await ctx.db.get(args.videoId);
    if (!video) {
      throw new ConvexError("Video not found");
    }

    const contract = await ctx.db.get(video.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Verify the user is a founder of this app
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "Unauthorized - only app founders can make manual review decisions",
      );
    }

    // Allow manual review for videos that are in reviewing states
    if (
      video.status === "brand_reviewing" ||
      video.status === "team_reviewing"
    ) {
      // Update video status and manual review reason
      await ctx.db.patch(args.videoId, {
        status: args.decision,
        manualReviewReason:
          video.status === "team_reviewing" ? undefined : args.reason,
        rejectionReason:
          video.status === "team_reviewing" && args.decision === "approved"
            ? undefined
            : video.status === "team_reviewing" && args.decision === "rejected"
              ? args.reason
              : video.rejectionReason,
      });
    } else if (video.status === "ai_reviewing" || video.status === "approved") {
      await ctx.db.patch(args.videoId, {
        status: args.decision,
        rejectionReason: args.reason,
      });
    } else {
      throw new ConvexError(
        "The video is rejected, please ask the creator to contest the decision instead.",
      );
    }

    // Notify creator about the manual review decision
    const creator = await ctx.db.get(video.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const founderUser = await ctx.db.get(userId);
    if (!founderUser) {
      throw new ConvexError("Founder user not found");
    }

    await ctx.db.insert("notifications", {
      userId: creator.userId,
      message: `Your contested video for ${app.name} has been ${args.decision} after manual review`,
      redirectTo: `${process.env.SITE_URL}/partnerships/${contract._id}`,
      isRead: false,
      creatorId: creator._id,
    });

    return { success: true };
  },
});

export const deleteContractVideo = mutation({
  args: {
    videoId: v.id("contractVideos"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const video = await ctx.db.get(args.videoId);
    if (!video) {
      throw new ConvexError("Video not found");
    }

    const contract = await ctx.db.get(video.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Verify the user is a founder of this app
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "Unauthorized - only app founders can delete published videos",
      );
    }

    // Unlink this video from any video projects that reference it
    const allProjects = await ctx.db
      .query("creatorVideoProjects")
      .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
      .collect();

    const linkedProjects = allProjects.filter(
      (project) => project.contractVideoId === args.videoId,
    );

    for (const project of linkedProjects) {
      await ctx.db.patch(project._id, {
        contractVideoId: undefined,
      });
    }

    // Delete any analytics snapshots associated with this video
    const analyticsSnapshots = await ctx.db
      .query("contractVideoAnalytics")
      .withIndex("by_contract_video", (q) =>
        q.eq("contractVideoId", args.videoId),
      )
      .collect();

    for (const snapshot of analyticsSnapshots) {
      await ctx.db.delete(snapshot._id);
    }

    // Note: Comments are version-level (creatorVideoComments), not video-level,
    // so we don't need to delete comments here. The video projects linked to this
    // video will be unlinked above, but the comments remain with the versions.

    // Delete the video record
    await ctx.db.delete(args.videoId);

    return { success: true };
  },
});

// only used for testing/emergencies
export const deleteAllInstagramVideos = internalMutation({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const creatorVideos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();

    for (const video of creatorVideos) {
      if (video.platform === "instagram") {
        await ctx.db.delete(video._id);
      }
    }
  },
});

export const getLeaderboardData = query({
  args: {
    contractId: v.optional(v.id("creatorContracts")),
  },
  handler: async (ctx, args) => {
    if (!args.contractId) {
      return [];
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Get all videos (approved or without status - for backwards compatibility)
    const allVideos = await ctx.runQuery(
      internal.videos.getVideosByCampaignId,
      {
        campaignId: contract.campaignId,
      },
    );

    // Filter to only include approved videos or videos without status (backwards compatibility)
    const videos = allVideos.filter(
      (video) => !video.status || video.status === "approved",
    );

    // Group videos by creator and calculate total views
    const creatorStats = new Map();

    for (const video of videos) {
      const creator = await ctx.db.get(video.creatorId);
      if (!creator) continue;

      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser) continue;

      const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
        ...creatorUser,
      });

      const stats = creatorStats.get(creator._id) || {
        creatorId: creator._id,
        name: creatorUser.name,
        avatarUrl: avatarUrl || undefined,
        totalViews: 0,
        totalLikes: 0,
        totalVideos: 0,
        videos: [],
      };

      stats.totalViews += video.views || 0;
      stats.totalLikes += video.likes || 0;
      stats.totalVideos += 1;
      stats.videos.push({
        title: video.title,
        url: video.url,
        views: video.views,
        likes: video.likes,
        platform: video.platform,
        postDate: video.postDate,
      });

      creatorStats.set(creator._id, stats);
    }

    // Convert to array and sort by total views
    return Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .filter((stats) => stats.totalVideos > 0);
  },
});

export const getUGCAcceleratorLeaderboardData = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    // Get the creator record to check if they're a UGC Accelerator member
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Get all UGC Accelerator members
    const ugcAcceleratorCreators = await ctx.db
      .query("creators")
      .withIndex("by_isUGCAcceleratorMember", (q) =>
        q.eq("isUGCAcceleratorMember", true),
      )
      .collect();

    const creatorIds = new Set(ugcAcceleratorCreators.map((c) => c._id));

    // Get all approved videos
    const allVideos = await ctx.db
      .query("contractVideos")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    // Filter to only videos from UGC Accelerator creators
    const ugcAcceleratorVideos = allVideos.filter((video) =>
      creatorIds.has(video.creatorId),
    );

    // Group videos by creator and calculate total views
    const creatorStats = new Map();

    for (const video of ugcAcceleratorVideos) {
      const creator = await ctx.db.get(video.creatorId);
      if (!creator) continue;

      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser) continue;

      const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
        ...creatorUser,
      });

      const stats = creatorStats.get(creator._id) || {
        creatorId: creator._id,
        name: creatorUser.name,
        avatarUrl: avatarUrl || undefined,
        totalViews: 0,
        totalLikes: 0,
        totalVideos: 0,
        videos: [],
      };

      stats.totalViews += video.views || 0;
      stats.totalLikes += video.likes || 0;
      stats.totalVideos += 1;
      stats.videos.push({
        title: video.title,
        url: video.url,
        views: video.views,
        likes: video.likes,
        platform: video.platform,
        postDate: video.postDate,
      });

      creatorStats.set(creator._id, stats);
    }

    // Convert to array and sort by total views
    return Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .filter((stats) => stats.totalVideos > 0);
  },
});

export const getCustomLeaderboardData = query({
  args: {
    leaderboardId: v.id("customLeaderboards"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    // Get all creators in this custom leaderboard
    const customLeaderboardCreators = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_leaderboard", (q) =>
        q.eq("leaderboardId", args.leaderboardId),
      )
      .collect();

    const creatorIds = new Set(
      customLeaderboardCreators.map((c) => c.creatorId),
    );

    if (creatorIds.size === 0) {
      return [];
    }

    // Get all approved videos from these creators (all-time, across all campaigns)
    const allVideos = await ctx.db
      .query("contractVideos")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    // Filter to only videos from creators in this custom leaderboard
    const customLeaderboardVideos = allVideos.filter((video) =>
      creatorIds.has(video.creatorId),
    );

    // Group videos by creator and calculate total views
    const creatorStats = new Map();

    for (const video of customLeaderboardVideos) {
      const creator = await ctx.db.get(video.creatorId);
      if (!creator) continue;

      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser) continue;

      const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
        ...creatorUser,
      });

      const stats = creatorStats.get(creator._id) || {
        creatorId: creator._id,
        name: creatorUser.name,
        avatarUrl: avatarUrl || undefined,
        totalViews: 0,
        totalLikes: 0,
        totalVideos: 0,
        videos: [],
      };

      stats.totalViews += video.views || 0;
      stats.totalLikes += video.likes || 0;
      stats.totalVideos += 1;
      stats.videos.push({
        title: video.title,
        url: video.url,
        views: video.views,
        likes: video.likes,
        platform: video.platform,
        postDate: video.postDate,
      });

      creatorStats.set(creator._id, stats);
    }

    // Convert to array and sort by total views
    return Array.from(creatorStats.values())
      .sort((a, b) => b.totalViews - a.totalViews)
      .filter((stats) => stats.totalVideos > 0);
  },
});

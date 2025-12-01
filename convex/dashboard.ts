import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import {
  calculateEarningsForContract,
  calculateVideoRequirements,
} from "./helpers";

import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { query } from "./_generated/server";

export const getCreatorDashboard = query({
  args: {
    contractId: v.optional(v.id("creatorContracts")),
  },
  handler: async (ctx, args) => {
    console.log("args", args);
    if (!args.contractId) {
      return {
        videos: [],
        earningsFlatFee: 0,
        earningsPerVideoBonus: 0,
        earningsCPM: 0,
        totalRequiredVideos: null,
        postsLeft: null,
        totalViews: 0,
        medianViews: 0,
        videoStatusCounts: {
          draft: 0,
          review: 0,
          approved: 0,
          rejected: 0,
        },
        campaign: null,
      };
    }

    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const contract = await ctx.db.get(
      args.contractId as Id<"creatorContracts">,
    );

    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    if (contract.creatorId !== creator._id) {
      throw new ConvexError("Unauthorized");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
      .collect();

    // Only include approved videos for earnings calculations
    const validVideosForEarnings = videos.filter(
      (video) => !video.status || video.status === "approved",
    );

    const { earningsFlatFee, earningsPerVideoBonus, earningsCPM } =
      calculateEarningsForContract(contract, validVideosForEarnings);

    const videoRequirements = calculateVideoRequirements(
      contract,
      validVideosForEarnings,
    );

    // Calculate total views (only approved videos)
    const totalViews = validVideosForEarnings.reduce(
      (sum, video) => sum + (video.views || 0),
      0,
    );

    // Calculate median views per video (only approved videos)
    const viewCounts = validVideosForEarnings
      .map((video) => video.views || 0)
      .sort((a, b) => a - b);
    let medianViews = 0;
    if (viewCounts.length > 0) {
      const mid = Math.floor(viewCounts.length / 2);
      medianViews =
        viewCounts.length % 2 === 0
          ? (viewCounts[mid - 1] + viewCounts[mid]) / 2
          : viewCounts[mid];
    }

    // Get video project status counts for influencer campaigns
    const videoStatusCounts = {
      draft: 0,
      review: 0,
      approved: 0,
      rejected: 0,
    };

    const videoProjects = await ctx.db
      .query("creatorVideoProjects")
      .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
      .collect();

    for (const project of videoProjects) {
      const latestVersion = await ctx.db
        .query("creatorVideoVersion")
        .withIndex("by_project", (q) => q.eq("projectId", project._id))
        .order("desc")
        .first();

      const status = latestVersion?.status || "draft";

      if (status === "draft") {
        videoStatusCounts.draft++;
      } else if (
        status === "ai_reviewing" ||
        status === "team_reviewing" ||
        status === "brand_reviewing"
      ) {
        videoStatusCounts.review++;
      } else if (status === "approved") {
        videoStatusCounts.approved++;
      } else if (
        status === "rejected" ||
        status === "ai_rejected" ||
        status === "team_rejected"
      ) {
        videoStatusCounts.rejected++;
      }
    }

    // Get campaign info
    const campaign = await ctx.db.get(contract.campaignId as Id<"campaigns">);

    // Calculate total campaign earnings if campaign has a prizePool
    let totalCampaignEarnings = 0;
    let remainingBudget = 0;

    if (campaign?.prizePool) {
      // Get all approved videos for this campaign
      const allCampaignVideos = await ctx.runQuery(
        internal.videos.getVideosByCampaignId,
        {
          campaignId: campaign._id,
        },
      );

      totalCampaignEarnings = allCampaignVideos
        .filter((v) => v.status === "approved")
        .reduce((sum, v) => sum + (v.earnings || 0), 0);

      remainingBudget = Math.max(0, campaign.prizePool - totalCampaignEarnings);
    }

    return {
      videos,
      earningsFlatFee,
      earningsPerVideoBonus,
      earningsCPM,
      totalRequiredVideos: videoRequirements?.totalRequired ?? null,
      postsLeft: videoRequirements?.postsLeft ?? null,
      totalViews,
      medianViews,
      videoStatusCounts,
      campaign,
      totalCampaignEarnings,
      remainingBudget,
    };
  },
});

export const getAppFoundersDashboard = query({
  args: {
    appId: v.id("apps"),
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized");
    }

    const appCreatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    const publishedVideos: Doc<"contractVideos">[] = [];

    for (const contract of appCreatorContracts) {
      const contractVideos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .order("desc")
        .collect();
      publishedVideos.push(...contractVideos);
    }

    const videoStatusCountsByContractStatus: Record<
      string,
      {
        draft: number;
        review: number;
        approved: number;
        rejected: number;
      }
    > = {};

    for (const contract of appCreatorContracts) {
      const contractStatus = contract.status;

      // Initialize counts for this contract status if not exists
      if (!videoStatusCountsByContractStatus[contractStatus]) {
        videoStatusCountsByContractStatus[contractStatus] = {
          draft: 0,
          review: 0,
          approved: 0,
          rejected: 0,
        };
      }

      const videoProjects = await ctx.db
        .query("creatorVideoProjects")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();

      for (const project of videoProjects) {
        const latestVersion = await ctx.db
          .query("creatorVideoVersion")
          .withIndex("by_project", (q) => q.eq("projectId", project._id))
          .order("desc")
          .first();

        const status = latestVersion?.status;

        // Count statuses for breakdown, grouped by contract status
        if (status === "draft") {
          videoStatusCountsByContractStatus[contractStatus].draft++;
        } else if (
          status === "ai_reviewing" ||
          status === "team_reviewing" ||
          status === "brand_reviewing"
        ) {
          videoStatusCountsByContractStatus[contractStatus].review++;
        } else if (status === "approved") {
          videoStatusCountsByContractStatus[contractStatus].approved++;
        } else if (
          status === "rejected" ||
          status === "ai_rejected" ||
          status === "team_rejected"
        ) {
          videoStatusCountsByContractStatus[contractStatus].rejected++;
        }
      }
    }

    const unpaidCreatorContracts = appCreatorContracts.filter(
      (contract) => !contract.paidAmount,
    );

    let unpaidCreatorContractsToPay = 0;
    for (const contract of unpaidCreatorContracts) {
      // Filter out rejected videos when calculating earnings
      const contractVideos = publishedVideos.filter(
        (video) =>
          video.contractId === contract._id &&
          (!video.status || video.status === "approved"),
      );

      const { earningsFlatFee, earningsPerVideoBonus, earningsCPM } =
        calculateEarningsForContract(contract, contractVideos);
      unpaidCreatorContractsToPay +=
        earningsFlatFee + earningsPerVideoBonus + earningsCPM;
    }

    const allCreators = await Promise.all(
      appCreatorContracts
        .map((contract) => contract.creatorId)
        .map(async (creatorId) => {
          const creator = await ctx.db.get(creatorId);
          if (!creator) return null;
          const creatorProfile = await ctx.db.get(creator.userId);
          if (!creatorProfile) return null;

          // Fetch connected social channels for this creator
          const creatorAuth = await ctx.db
            .query("creatorAuthTokens")
            .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
            .first();

          const socials = {
            instagram:
              creatorAuth?.instagram
                ?.map((acc) => acc.handle)
                .filter(Boolean) || [],
            tiktok:
              creatorAuth?.tiktok?.map((acc) => acc.handle).filter(Boolean) ||
              [],
            youtube:
              creatorAuth?.youtube?.map((acc) => acc.handle).filter(Boolean) ||
              [],
          } as {
            instagram: string[];
            tiktok: string[];
            youtube: string[];
          };

          // Get all contracts for this creator
          const creatorContracts = appCreatorContracts.filter(
            (c) => c.creatorId === creatorId,
          );

          // Return an entry for each contract
          return creatorContracts.map((contract) => ({
            ...creator,
            name: creatorProfile.name,
            contract,
            socials,
          }));
        }),
    ).then((creatorsArrays) =>
      creatorsArrays
        .filter(
          (creator): creator is NonNullable<typeof creator> => creator !== null,
        )
        .flat(),
    );

    const campaign = await ctx.db.get(args.campaignId);

    // Calculate total campaign earnings if campaign has a prizePool
    let totalCampaignEarnings = 0;
    let remainingBudget = 0;

    if (campaign?.prizePool) {
      totalCampaignEarnings = publishedVideos
        .filter((v) => v.status === "approved")
        .reduce((sum, v) => sum + (v.earnings || 0), 0);

      remainingBudget = Math.max(0, campaign.prizePool - totalCampaignEarnings);
    }

    // Get video projects details if campaign requires manual video review
    const videoProjectsDetails: Array<{
      creatorName: string;
      projectTitle: string;
      status: string;
      contractStatus: string;
      projectId: string;
      creatorId: string;
      contractId: string;
      createdAt: number;
      linkedVideoTitle: string | null;
      contractVideoId: string | null;
    }> = [];

    if (
      campaign?.manualVideoReviewRequired ||
      campaign?.teamVideoReviewRequired
    ) {
      for (const contract of appCreatorContracts) {
        // Get creator information
        const creator = await ctx.db.get(contract.creatorId);
        const creatorProfile = creator
          ? await ctx.db.get(creator.userId)
          : null;
        const creatorName =
          creatorProfile?.name || creatorProfile?.email || "Unknown Creator";

        const videoProjects = await ctx.db
          .query("creatorVideoProjects")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        for (const project of videoProjects) {
          const latestVersion = await ctx.db
            .query("creatorVideoVersion")
            .withIndex("by_project", (q) => q.eq("projectId", project._id))
            .order("desc")
            .first();

          const status = latestVersion?.status || "draft";

          // Get linked contract video info if it exists
          let linkedVideoTitle = null;
          let contractVideoId = null;
          if (project.contractVideoId) {
            const linkedVideo = await ctx.db.get(project.contractVideoId);
            linkedVideoTitle = linkedVideo?.title || null;
            contractVideoId = project.contractVideoId;
          }

          // Add to detailed list
          videoProjectsDetails.push({
            creatorName,
            projectTitle: project.title,
            status,
            contractStatus: contract.status,
            projectId: project._id,
            creatorId: contract.creatorId,
            contractId: contract._id,
            createdAt: project._creationTime,
            linkedVideoTitle,
            contractVideoId,
          });
        }
      }
    }

    return {
      publishedVideos,
      videoStatusCountsByContractStatus,
      unpaidCreatorContractsToPay,
      allCreators,
      campaign,
      appCreatorContracts,
      totalCampaignEarnings,
      remainingBudget,
      videoProjectsDetails,
    };
  },
});

export const getAppFoundersVideoDashboard = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized");
    }

    const creatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const videoStatusCountsByContractStatus: Record<
      string,
      {
        draft: number;
        review: number;
        approved: number;
        rejected: number;
      }
    > = {};

    const videoProjectsDetails: Array<{
      creatorName: string;
      projectTitle: string;
      status: string;
      contractStatus: string;
      projectId: string;
      creatorId: string;
      contractId: string;
    }> = [];

    for (const contract of creatorContracts) {
      // Initialize counts for this contract status if not exists
      if (!videoStatusCountsByContractStatus[contract.status]) {
        videoStatusCountsByContractStatus[contract.status] = {
          draft: 0,
          review: 0,
          approved: 0,
          rejected: 0,
        };
      }

      // Get creator information
      const creator = await ctx.db.get(contract.creatorId);
      const creatorProfile = creator ? await ctx.db.get(creator.userId) : null;
      const creatorName =
        creatorProfile?.name || creatorProfile?.email || "Unknown Creator";

      const videoProjects = await ctx.db
        .query("creatorVideoProjects")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();

      for (const project of videoProjects) {
        const latestVersion = await ctx.db
          .query("creatorVideoVersion")
          .withIndex("by_project", (q) => q.eq("projectId", project._id))
          .order("desc")
          .first();

        const status = latestVersion?.status || "draft";

        // Add to detailed list
        videoProjectsDetails.push({
          creatorName,
          projectTitle: project.title,
          status,
          contractStatus: contract.status,
          projectId: project._id,
          creatorId: contract.creatorId,
          contractId: contract._id,
        });

        // Count statuses for breakdown, grouped by contract status
        if (status === "draft") {
          videoStatusCountsByContractStatus[contract.status].draft++;
        } else if (
          status === "ai_reviewing" ||
          status === "team_reviewing" ||
          status === "brand_reviewing"
        ) {
          videoStatusCountsByContractStatus[contract.status].review++;
        } else if (status === "approved") {
          videoStatusCountsByContractStatus[contract.status].approved++;
        } else if (
          status === "rejected" ||
          status === "ai_rejected" ||
          status === "team_rejected"
        ) {
          videoStatusCountsByContractStatus[contract.status].rejected++;
        }
      }
    }

    return {
      videoStatusCountsByContractStatus,
      videoProjectsDetails,
    };
  },
});

export const getCreatorCampaigns = query({
  args: {},
  handler: async (ctx, _) => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", "active"),
      )
      .collect();

    const contractsWithCampaignsAndApp = await Promise.all(
      creatorContracts.map(async (contract) => {
        const campaign = await ctx.db.get(
          contract.campaignId as Id<"campaigns">,
        );
        if (!campaign) return null;
        const app = await ctx.db.get(contract.appId as Id<"apps">);
        if (!app) return null;
        const logo: string = await ctx.runQuery(internal.helpers.getAppLogo, {
          ...app,
        });
        return {
          contract,
          campaign,
          app: {
            ...app,
            logo,
          },
        };
      }),
    );

    return contractsWithCampaignsAndApp.filter(
      (contract): contract is NonNullable<typeof contract> => contract !== null,
    );
  },
});

export const getAppCampaignsAggregateStats = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized");
    }

    // Get all campaigns for this app
    const campaigns = await ctx.db
      .query("campaigns")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    // Get all contracts for all campaigns
    const allContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    // Get all videos for all contracts
    const allVideos: Doc<"contractVideos">[] = [];
    for (const contract of allContracts) {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();
      allVideos.push(...videos);
    }

    // Filter to only approved videos for view calculations
    const approvedVideosForStats = allVideos.filter(
      (video) => video.status === "approved",
    );

    // Calculate total views across all campaigns (approved videos only)
    const totalViews = approvedVideosForStats.reduce(
      (sum, video) => sum + (video.views || 0),
      0,
    );

    // Calculate videos by platform (approved videos only)
    const videosByPlatform: Record<string, number> = {};
    for (const video of approvedVideosForStats) {
      const platform = video.platform || "unknown";
      videosByPlatform[platform] = (videosByPlatform[platform] || 0) + 1;
    }

    // Calculate unique creators by campaign type
    const creatorsByCampaignType: Record<string, Set<string>> = {
      CiR: new Set(),
      influencer: new Set(),
      challenge: new Set(),
    };

    // Create a map of campaign ID to campaign type
    const campaignTypeMap = new Map<
      string,
      "CiR" | "influencer" | "challenge"
    >();
    for (const campaign of campaigns) {
      campaignTypeMap.set(campaign._id, campaign.type);
    }

    // Group creators by campaign type
    for (const contract of allContracts) {
      const campaignType = campaignTypeMap.get(contract.campaignId);
      if (campaignType && creatorsByCampaignType[campaignType]) {
        creatorsByCampaignType[campaignType].add(contract.creatorId);
      }
    }

    // Calculate total unique creators across all types (deduplicated)
    const allUniqueCreators = new Set<string>();
    for (const contract of allContracts) {
      allUniqueCreators.add(contract.creatorId);
    }

    // Convert Sets to counts
    const uniqueCreatorsByType: Record<string, number> = {
      CiR: creatorsByCampaignType.CiR.size,
      influencer: creatorsByCampaignType.influencer.size,
      challenge: creatorsByCampaignType.challenge.size,
    };

    // Calculate per-campaign stats
    const campaignStats: Array<{
      campaignId: string;
      totalViews: number;
      totalVideos: number;
      videosByPlatform: Record<string, number>;
      uniqueCreators: number;
      topPerformers: Array<{
        creatorId: string;
        name: string;
        avatarUrl: string | null;
        totalViews: number;
        totalLikes: number;
        totalVideos: number;
      }>;
    }> = [];

    for (const campaign of campaigns) {
      // Get contracts for this campaign
      const campaignContracts = allContracts.filter(
        (contract) => contract.campaignId === campaign._id,
      );

      // Get videos for this campaign
      const campaignVideos: Doc<"contractVideos">[] = [];
      for (const contract of campaignContracts) {
        const videos = await ctx.db
          .query("contractVideos")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();
        campaignVideos.push(...videos);
      }

      // Filter to only approved videos for this campaign
      const approvedCampaignVideos = campaignVideos.filter(
        (video) => video.status === "approved",
      );

      // Calculate views for this campaign (approved videos only)
      const campaignViews = approvedCampaignVideos.reduce(
        (sum, video) => sum + (video.views || 0),
        0,
      );

      // Calculate videos by platform for this campaign (approved videos only)
      const campaignVideosByPlatform: Record<string, number> = {};
      for (const video of approvedCampaignVideos) {
        const platform = video.platform || "unknown";
        campaignVideosByPlatform[platform] =
          (campaignVideosByPlatform[platform] || 0) + 1;
      }

      // Calculate unique creators for this campaign
      const campaignUniqueCreators = new Set<string>();
      for (const contract of campaignContracts) {
        campaignUniqueCreators.add(contract.creatorId);
      }

      // Calculate top 3 performers (creators with most views)
      const creatorStatsMap = new Map<
        string,
        {
          creatorId: string;
          totalViews: number;
          totalLikes: number;
          totalVideos: number;
        }
      >();

      for (const contract of campaignContracts) {
        // Get videos for this contract (approved only)
        const contractVideos = approvedCampaignVideos.filter(
          (v) => v.contractId === contract._id,
        );

        if (contractVideos.length === 0) continue;

        const totalViews = contractVideos.reduce(
          (sum, v) => sum + (v.views || 0),
          0,
        );
        const totalLikes = contractVideos.reduce(
          (sum, v) => sum + (v.likes || 0),
          0,
        );

        creatorStatsMap.set(contract.creatorId, {
          creatorId: contract.creatorId,
          totalViews,
          totalLikes,
          totalVideos: contractVideos.length,
        });
      }

      // Get top 3 creators by views
      const topPerformersData: Array<{
        creatorId: string;
        name: string;
        avatarUrl: string | null;
        totalViews: number;
        totalLikes: number;
        totalVideos: number;
      }> = [];

      const sortedCreators = Array.from(creatorStatsMap.entries())
        .sort((a, b) => b[1].totalViews - a[1].totalViews)
        .slice(0, 3);

      for (const [creatorId, stats] of sortedCreators) {
        const creator = await ctx.db.get(creatorId as Id<"creators">);
        if (!creator) continue;

        const user = await ctx.db.get(creator.userId);
        if (!user) continue;

        topPerformersData.push({
          creatorId,
          name: user.name || "Unknown Creator",
          avatarUrl: user.image || null,
          totalViews: stats.totalViews,
          totalLikes: stats.totalLikes,
          totalVideos: stats.totalVideos,
        });
      }

      campaignStats.push({
        campaignId: campaign._id,
        totalViews: campaignViews,
        totalVideos: approvedCampaignVideos.length,
        videosByPlatform: campaignVideosByPlatform,
        uniqueCreators: campaignUniqueCreators.size,
        topPerformers: topPerformersData,
      });
    }

    // Calculate top 5 highest performing content across all campaigns
    // Use already filtered approved videos
    // Sort by views descending and take top 5
    const topVideos = approvedVideosForStats
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5);

    // Get creator and video details for top videos
    const topContent: Array<{
      videoId: string;
      videoTitle: string;
      platform: string;
      views: number;
      likes: number;
      creatorId: string;
      creatorName: string;
      creatorAvatarUrl: string | null;
      campaignId: string;
      campaignName: string;
    }> = [];

    for (const video of topVideos) {
      // Get contract to find creator and campaign
      const contract = allContracts.find((c) => c._id === video.contractId);
      if (!contract) continue;

      // Get creator
      const creator = await ctx.db.get(contract.creatorId as Id<"creators">);
      if (!creator) continue;

      // Get creator user profile
      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser) continue;

      // Get campaign
      const campaign = await ctx.db.get(contract.campaignId as Id<"campaigns">);
      if (!campaign) continue;

      topContent.push({
        videoId: video._id,
        videoTitle: video.title || "Untitled Video",
        platform: video.platform || "unknown",
        views: video.views || 0,
        likes: video.likes || 0,
        creatorId: contract.creatorId,
        creatorName: creatorUser.name || "Unknown Creator",
        creatorAvatarUrl: creatorUser.image || null,
        campaignId: campaign._id,
        campaignName: campaign.name,
      });
    }

    return {
      totalViews,
      videosByPlatform,
      uniqueCreatorsByType,
      totalUniqueCreators: allUniqueCreators.size,
      campaignStats,
      topContent,
    };
  },
});

export const getApprovedVideosForCampaigns = query({
  args: {
    campaignIds: v.array(v.id("campaigns")),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const startTime = Date.now();
    console.log(`[PERF] getApprovedVideosForCampaigns started`);

    // Get all contracts for the selected campaigns (or all campaigns if empty array)
    const contractStartTime = Date.now();
    const contracts: Doc<"creatorContracts">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all contracts
      const allContracts = await ctx.db.query("creatorContracts").collect();
      contracts.push(...allContracts);
    } else {
      for (const campaignId of args.campaignIds) {
        const campaignContracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
          .collect();
        contracts.push(...campaignContracts);
      }
    }
    console.log(
      `[PERF] Contracts query took ${Date.now() - contractStartTime}ms, found ${contracts.length} contracts`,
    );

    // Get all approved videos from these contracts - OPTIMIZED: query per contract using index
    const videoStartTime = Date.now();
    const approvedVideos: Doc<"contractVideos">[] = [];
    const videoToContractMap = new Map<
      Id<"contractVideos">,
      Id<"creatorContracts">
    >();

    // Query videos per contract using by_contract_and_status index (much faster than fetching all)
    // Batch queries in parallel for better performance
    const videoQueries = contracts.map(async (contract) => {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract_and_status", (q) =>
          q.eq("contractId", contract._id).eq("status", "approved"),
        )
        .collect();

      // Filter by dateRange if provided (based on postDate)
      if (args.dateRange) {
        return videos.filter((video) => {
          if (!video.postDate) return false;
          return (
            video.postDate >= args.dateRange!.startDate &&
            video.postDate <= args.dateRange!.endDate
          );
        });
      }
      return videos;
    });

    const videoArrays = await Promise.all(videoQueries);
    for (let i = 0; i < videoArrays.length; i++) {
      const videos = videoArrays[i];
      const contract = contracts[i];
      for (const video of videos) {
        approvedVideos.push(video);
        videoToContractMap.set(video._id, contract._id);
      }
    }
    console.log(
      `[PERF] Videos query took ${Date.now() - videoStartTime}ms, found ${approvedVideos.length} videos`,
    );

    // Cache creator info - OPTIMIZED: batch query creators and users
    const creatorStartTime = Date.now();
    const creatorMap = new Map<
      Id<"creators">,
      Doc<"creators"> & { name: string }
    >();
    const uniqueCreatorIds = new Set(
      contracts.map((c) => c.creatorId).filter(Boolean),
    );

    // Batch fetch creators
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );

    // Batch fetch users for creators
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));

    // Build creator map
    for (let i = 0; i < creators.length; i++) {
      const creator = creators[i];
      if (creator && users[i]) {
        creatorMap.set(creator._id, {
          ...creator,
          name: users[i]?.name || "Unknown Creator",
        });
      }
    }
    console.log(
      `[PERF] Creator/User queries took ${Date.now() - creatorStartTime}ms, cached ${creatorMap.size} creators`,
    );

    // Get campaign info
    const campaigns: Doc<"campaigns">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all campaigns
      const allCampaigns = await ctx.db.query("campaigns").collect();
      campaigns.push(...allCampaigns);
    } else {
      for (const campaignId of args.campaignIds) {
        const campaign = await ctx.db.get(campaignId);
        if (campaign) {
          campaigns.push(campaign);
        }
      }
    }

    // Create a map of contract ID to creator ID
    const contractToCreatorMap = new Map<
      Id<"creatorContracts">,
      Id<"creators">
    >();
    for (const contract of contracts) {
      contractToCreatorMap.set(contract._id, contract.creatorId);
    }

    // Create a map of contract ID to contract for easy access to contract terms
    const contractMap = new Map<
      Id<"creatorContracts">,
      Doc<"creatorContracts">
    >();
    for (const contract of contracts) {
      contractMap.set(contract._id, contract);
    }

    const totalTime = Date.now() - startTime;
    console.log(
      `[PERF] getApprovedVideosForCampaigns completed in ${totalTime}ms`,
    );

    return {
      videos: approvedVideos,
      creators: Array.from(creatorMap.values()),
      campaigns,
      contracts: Array.from(contractMap.values()),
      videoToContractMap: Object.fromEntries(
        Array.from(videoToContractMap.entries()).map(([k, v]) => [k, v]),
      ),
      contractToCreatorMap: Object.fromEntries(
        Array.from(contractToCreatorMap.entries()).map(([k, v]) => [k, v]),
      ),
    };
  },
});

export const getApprovedVideosForCreators = query({
  args: {
    creatorIds: v.array(v.id("creators")),
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Get all contracts for the selected creators (across all campaigns)
    // If empty array, get all contracts
    const contracts: Doc<"creatorContracts">[] = [];
    if (args.creatorIds.length === 0) {
      // "All" option - get all contracts
      const allContracts = await ctx.db.query("creatorContracts").collect();
      contracts.push(...allContracts);
    } else {
      for (const creatorId of args.creatorIds) {
        const creatorContracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
          .collect();
        contracts.push(...creatorContracts);
      }
    }

    // Get all approved videos from these contracts - OPTIMIZED: query per contract using index
    const approvedVideos: Doc<"contractVideos">[] = [];
    const videoToContractMap = new Map<
      Id<"contractVideos">,
      Id<"creatorContracts">
    >();

    // Query videos per contract using by_contract_and_status index (much faster than fetching all)
    // Batch queries in parallel for better performance
    const videoQueries = contracts.map(async (contract) => {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract_and_status", (q) =>
          q.eq("contractId", contract._id).eq("status", "approved"),
        )
        .collect();

      // Filter by dateRange if provided (based on postDate)
      if (args.dateRange) {
        return videos.filter((video) => {
          if (!video.postDate) return false;
          return (
            video.postDate >= args.dateRange!.startDate &&
            video.postDate <= args.dateRange!.endDate
          );
        });
      }
      return videos;
    });

    const videoArrays = await Promise.all(videoQueries);
    for (let i = 0; i < videoArrays.length; i++) {
      const videos = videoArrays[i];
      const contract = contracts[i];
      for (const video of videos) {
        approvedVideos.push(video);
        videoToContractMap.set(video._id, contract._id);
      }
    }

    // Cache creator info - OPTIMIZED: batch query creators and users
    const creatorMap = new Map<
      Id<"creators">,
      Doc<"creators"> & { name: string }
    >();
    const uniqueCreatorIds = new Set(
      contracts.map((c) => c.creatorId).filter(Boolean),
    );

    // Batch fetch creators
    const creators = await Promise.all(
      Array.from(uniqueCreatorIds).map((id) => ctx.db.get(id)),
    );

    // Batch fetch users for creators
    const userIds = creators
      .filter((c): c is Doc<"creators"> => c !== null)
      .map((c) => c.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));

    // Build creator map
    for (let i = 0; i < creators.length; i++) {
      const creator = creators[i];
      if (creator && users[i]) {
        creatorMap.set(creator._id, {
          ...creator,
          name: users[i]?.name || "Unknown Creator",
        });
      }
    }

    // Get unique campaigns from contracts
    const campaignIds = new Set<Id<"campaigns">>();
    for (const contract of contracts) {
      campaignIds.add(contract.campaignId);
    }

    const campaigns: Doc<"campaigns">[] = [];
    for (const campaignId of campaignIds) {
      const campaign = await ctx.db.get(campaignId);
      if (campaign) {
        campaigns.push(campaign);
      }
    }

    // Create a map of contract ID to creator ID
    const contractToCreatorMap = new Map<
      Id<"creatorContracts">,
      Id<"creators">
    >();
    for (const contract of contracts) {
      contractToCreatorMap.set(contract._id, contract.creatorId);
    }

    // Create a map of contract ID to contract for easy access to contract terms
    const contractMap = new Map<
      Id<"creatorContracts">,
      Doc<"creatorContracts">
    >();
    for (const contract of contracts) {
      contractMap.set(contract._id, contract);
    }

    return {
      videos: approvedVideos,
      creators: Array.from(creatorMap.values()),
      campaigns,
      contracts: Array.from(contractMap.values()),
      videoToContractMap: Object.fromEntries(
        Array.from(videoToContractMap.entries()).map(([k, v]) => [k, v]),
      ),
      contractToCreatorMap: Object.fromEntries(
        Array.from(contractToCreatorMap.entries()).map(([k, v]) => [k, v]),
      ),
    };
  },
});

export const getApprovedVideosForTags = query({
  args: {
    tags: v.array(v.string()), // Array of tag names, e.g., ["UGC Accelerator"]
    dateRange: v.optional(
      v.object({
        startDate: v.number(),
        endDate: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    // Map tag names to creator filters
    const creatorIds = new Set<Id<"creators">>();

    // If empty tags array, get all creators (for "All" option)
    if (args.tags.length === 0) {
      const allCreators = await ctx.db.query("creators").collect();
      for (const creator of allCreators) {
        creatorIds.add(creator._id);
      }
    } else {
      // Handle UGC Accelerator tag
      if (args.tags.includes("UGC Accelerator")) {
        const ugcAcceleratorCreators = await ctx.db
          .query("creators")
          .withIndex("by_isUGCAcceleratorMember", (q) =>
            q.eq("isUGCAcceleratorMember", true),
          )
          .collect();
        for (const creator of ugcAcceleratorCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle Creator Partner tag
      if (args.tags.includes("Creator Partner")) {
        const creatorPartnerCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCreatorPartner", (q) =>
            q.eq("isCreatorPartner", true),
          )
          .collect();
        for (const creator of creatorPartnerCreators) {
          creatorIds.add(creator._id);
        }
      }
      // Handle CiR tag
      if (args.tags.includes("CiR")) {
        const ciRCreators = await ctx.db
          .query("creators")
          .withIndex("by_isCiR", (q) => q.eq("isCiR", true))
          .collect();
        for (const creator of ciRCreators) {
          creatorIds.add(creator._id);
        }
      }
    }

    // Get all contracts for the selected creators (across all campaigns)
    const contracts: Doc<"creatorContracts">[] = [];
    for (const creatorId of creatorIds) {
      const creatorContracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
        .collect();
      contracts.push(...creatorContracts);
    }

    // Get all approved videos from these contracts with contract mapping
    const approvedVideos: Doc<"contractVideos">[] = [];
    const videoToContractMap = new Map<
      Id<"contractVideos">,
      Id<"creatorContracts">
    >();
    const creatorMap = new Map<
      Id<"creators">,
      Doc<"creators"> & { name: string }
    >();

    for (const contract of contracts) {
      const contractVideos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract_and_status", (q) =>
          q.eq("contractId", contract._id).eq("status", "approved"),
        )
        .collect();

      for (const video of contractVideos) {
        // Filter by dateRange if provided (based on postDate)
        if (args.dateRange && video.postDate) {
          if (
            video.postDate < args.dateRange.startDate ||
            video.postDate > args.dateRange.endDate
          ) {
            continue;
          }
        }
        approvedVideos.push(video);
        videoToContractMap.set(video._id, contract._id);
      }

      // Cache creator info
      if (!creatorMap.has(contract.creatorId)) {
        const creator = await ctx.db.get(contract.creatorId);
        if (!creator) continue;
        const user = await ctx.db.get(creator?.userId);
        if (user) {
          creatorMap.set(contract.creatorId, {
            ...creator,
            name: user.name || "Unknown Creator",
          });
        }
      }
    }

    // Get unique campaigns from contracts
    const campaignIds = new Set<Id<"campaigns">>();
    for (const contract of contracts) {
      campaignIds.add(contract.campaignId);
    }

    const campaigns: Doc<"campaigns">[] = [];
    for (const campaignId of campaignIds) {
      const campaign = await ctx.db.get(campaignId);
      if (campaign) {
        campaigns.push(campaign);
      }
    }

    // Create a map of contract ID to creator ID
    const contractToCreatorMap = new Map<
      Id<"creatorContracts">,
      Id<"creators">
    >();
    for (const contract of contracts) {
      contractToCreatorMap.set(contract._id, contract.creatorId);
    }

    // Create a map of contract ID to contract for easy access to contract terms
    const contractMap = new Map<
      Id<"creatorContracts">,
      Doc<"creatorContracts">
    >();
    for (const contract of contracts) {
      contractMap.set(contract._id, contract);
    }

    return {
      videos: approvedVideos,
      creators: Array.from(creatorMap.values()),
      campaigns,
      contracts: Array.from(contractMap.values()),
      videoToContractMap: Object.fromEntries(
        Array.from(videoToContractMap.entries()).map(([k, v]) => [k, v]),
      ),
      contractToCreatorMap: Object.fromEntries(
        Array.from(contractToCreatorMap.entries()).map(([k, v]) => [k, v]),
      ),
    };
  },
});

export const getCreatorVideoProjectStats = query({
  args: {
    creatorIds: v.array(v.id("creators")),
  },
  handler: async (ctx, args) => {
    // Get all contracts for the selected creators (across all campaigns)
    const contracts: Doc<"creatorContracts">[] = [];
    for (const creatorId of args.creatorIds) {
      const creatorContracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
        .collect();
      contracts.push(...creatorContracts);
    }

    // Group contracts by creator
    const contractsByCreator = new Map<
      Id<"creators">,
      Doc<"creatorContracts">[]
    >();
    for (const contract of contracts) {
      const existingContracts = contractsByCreator.get(contract.creatorId);
      if (existingContracts) {
        existingContracts.push(contract);
      } else {
        contractsByCreator.set(contract.creatorId, [contract]);
      }
    }

    // Get video project stats per creator
    const stats: Array<{
      creatorId: Id<"creators">;
      creatorName: string;
      avatarUrl: string | null;
      totalProjects: number;
      teamReviewing: number;
      brandReviewing: number;
      needsCreatorReview: number;
      published: number;
      brandCounts: Array<{
        appId: Id<"apps">;
        appName: string;
        totalProjects: number;
        teamReviewing: number;
        brandReviewing: number;
        needsCreatorReview: number;
        published: number;
      }>;
    }> = [];

    for (const [creatorId, creatorContracts] of contractsByCreator.entries()) {
      // Get creator info
      const creator = await ctx.db.get(creatorId);
      if (!creator) continue;
      const user = await ctx.db.get(creator.userId);
      if (!user) continue;

      let totalProjects = 0;
      let teamReviewing = 0;
      let brandReviewing = 0;
      let needsCreatorReview = 0;
      let published = 0;

      // Track projects by app/brand with full breakdown
      const brandProjectCounts = new Map<
        Id<"apps">,
        {
          appName: string;
          totalProjects: number;
          teamReviewing: number;
          brandReviewing: number;
          needsCreatorReview: number;
          published: number;
        }
      >();

      // Get all video projects for all contracts of this creator
      for (const contract of creatorContracts) {
        const app = await ctx.db.get(contract.appId);
        const appName = app?.name || "Unknown App";

        const videoProjects = await ctx.db
          .query("creatorVideoProjects")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        // Initialize brand stats if not exists
        const existing = brandProjectCounts.get(contract.appId);
        if (!existing) {
          brandProjectCounts.set(contract.appId, {
            appName,
            totalProjects: 0,
            teamReviewing: 0,
            brandReviewing: 0,
            needsCreatorReview: 0,
            published: 0,
          });
        }

        const brandStats = brandProjectCounts.get(contract.appId);
        if (!brandStats) continue;

        for (const project of videoProjects) {
          totalProjects++;
          brandStats.totalProjects++;

          // Check if published (has contractVideoId and linked contract video with approved status)
          if (project.contractVideoId) {
            const contractVideo = await ctx.db.get(project.contractVideoId);
            if (contractVideo && contractVideo.status === "approved") {
              published++;
              brandStats.published++;
            }
          }

          // Get latest version status to check review states
          const latestVersion = await ctx.db
            .query("creatorVideoVersion")
            .withIndex("by_project", (q) => q.eq("projectId", project._id))
            .order("desc")
            .first();

          const status = latestVersion?.status || "draft";

          // Team Reviewed: count projects that have been reviewed by team
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            teamReviewing++;
            brandStats.teamReviewing++;
          }

          // Brand Reviewed: count projects that have been reviewed by brand
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            brandReviewing++;
            brandStats.brandReviewing++;
          }

          // Needs Creator Review: count projects that have been rejected
          // (team_rejected, needs_review, or rejected status - needs creator to revise)
          if (
            status === "team_rejected" ||
            status === "needs_review" ||
            status === "rejected"
          ) {
            needsCreatorReview++;
            brandStats.needsCreatorReview++;
          }
        }
      }

      stats.push({
        creatorId,
        creatorName: user.name || "Unknown Creator",
        avatarUrl: user.image || null,
        totalProjects,
        teamReviewing,
        brandReviewing,
        needsCreatorReview,
        published,
        brandCounts: Array.from(brandProjectCounts.entries()).map(
          ([appId, data]) => ({
            appId,
            appName: data.appName,
            totalProjects: data.totalProjects,
            teamReviewing: data.teamReviewing,
            brandReviewing: data.brandReviewing,
            needsCreatorReview: data.needsCreatorReview,
            published: data.published,
          }),
        ),
      });
    }

    return stats;
  },
});

export const getCampaignsVideoProjectStats = query({
  args: {
    campaignIds: v.array(v.id("campaigns")), // Array of campaign IDs, empty array means all campaigns
  },
  handler: async (ctx, args) => {
    const startTime = Date.now();
    console.log(`[PERF] getCampaignsVideoProjectStats started`);

    // Get all contracts for the selected campaigns (or all campaigns if empty array)
    const contractStartTime = Date.now();
    const contracts: Doc<"creatorContracts">[] = [];
    if (args.campaignIds.length === 0) {
      // "All" option - get all contracts
      const allContracts = await ctx.db.query("creatorContracts").collect();
      contracts.push(...allContracts);
    } else {
      for (const campaignId of args.campaignIds) {
        const campaignContracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
          .collect();
        contracts.push(...campaignContracts);
      }
    }
    console.log(
      `[PERF] Contracts query took ${Date.now() - contractStartTime}ms, found ${contracts.length} contracts`,
    );

    // Group contracts by creator
    const contractsByCreator = new Map<
      Id<"creators">,
      Doc<"creatorContracts">[]
    >();
    for (const contract of contracts) {
      const existingContracts = contractsByCreator.get(contract.creatorId);
      if (existingContracts) {
        existingContracts.push(contract);
      } else {
        contractsByCreator.set(contract.creatorId, [contract]);
      }
    }

    // Get video project stats per creator
    const stats: Array<{
      creatorId: Id<"creators">;
      creatorName: string;
      avatarUrl: string | null;
      totalProjects: number;
      teamReviewing: number;
      brandReviewing: number;
      needsCreatorReview: number;
      published: number;
      brandCounts: Array<{
        appId: Id<"apps">;
        appName: string;
        totalProjects: number;
        teamReviewing: number;
        brandReviewing: number;
        needsCreatorReview: number;
        published: number;
      }>;
    }> = [];

    for (const [creatorId, creatorContracts] of contractsByCreator.entries()) {
      // Get creator info
      const creator = await ctx.db.get(creatorId);
      if (!creator) continue;
      const user = await ctx.db.get(creator.userId);
      if (!user) continue;

      let totalProjects = 0;
      let teamReviewing = 0;
      let brandReviewing = 0;
      let needsCreatorReview = 0;
      let published = 0;

      // Track projects by app/brand with full breakdown
      const brandProjectCounts = new Map<
        Id<"apps">,
        {
          appName: string;
          totalProjects: number;
          teamReviewing: number;
          brandReviewing: number;
          needsCreatorReview: number;
          published: number;
        }
      >();

      // Get all video projects for all contracts of this creator
      for (const contract of creatorContracts) {
        const app = await ctx.db.get(contract.appId);
        const appName = app?.name || "Unknown App";

        const videoProjects = await ctx.db
          .query("creatorVideoProjects")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        // Initialize brand stats if not exists
        const existing = brandProjectCounts.get(contract.appId);
        if (!existing) {
          brandProjectCounts.set(contract.appId, {
            appName,
            totalProjects: 0,
            teamReviewing: 0,
            brandReviewing: 0,
            needsCreatorReview: 0,
            published: 0,
          });
        }

        const brandStats = brandProjectCounts.get(contract.appId);
        if (!brandStats) continue;

        for (const project of videoProjects) {
          totalProjects++;
          brandStats.totalProjects++;

          // Check if published (has contractVideoId and linked contract video with approved status)
          if (project.contractVideoId) {
            const contractVideo = await ctx.db.get(project.contractVideoId);
            if (contractVideo && contractVideo.status === "approved") {
              published++;
              brandStats.published++;
            }
          }

          // Get latest version status to check review states
          const latestVersion = await ctx.db
            .query("creatorVideoVersion")
            .withIndex("by_project", (q) => q.eq("projectId", project._id))
            .order("desc")
            .first();

          const status = latestVersion?.status || "draft";

          // Team Reviewed: count projects that have been reviewed by team
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            teamReviewing++;
            brandStats.teamReviewing++;
          }

          // Brand Reviewed: count projects that have been reviewed by brand
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            brandReviewing++;
            brandStats.brandReviewing++;
          }

          // Needs Creator Review: count projects that have been rejected
          // (team_rejected, needs_review, or rejected status - needs creator to revise)
          if (
            status === "team_rejected" ||
            status === "needs_review" ||
            status === "rejected"
          ) {
            needsCreatorReview++;
            brandStats.needsCreatorReview++;
          }
        }
      }

      stats.push({
        creatorId,
        creatorName: user.name || "Unknown Creator",
        avatarUrl: user.image || null,
        totalProjects,
        teamReviewing,
        brandReviewing,
        needsCreatorReview,
        published,
        brandCounts: Array.from(brandProjectCounts.entries()).map(
          ([appId, data]) => ({
            appId,
            appName: data.appName,
            totalProjects: data.totalProjects,
            teamReviewing: data.teamReviewing,
            brandReviewing: data.brandReviewing,
            needsCreatorReview: data.needsCreatorReview,
            published: data.published,
          }),
        ),
      });
    }

    const totalTime = Date.now() - startTime;
    console.log(
      `[PERF] getCampaignsVideoProjectStats completed in ${totalTime}ms`,
    );

    return stats;
  },
});

export const getTagsVideoProjectStats = query({
  args: {
    tags: v.array(v.string()), // Array of tag names, e.g., ["UGC Accelerator"]
  },
  handler: async (ctx, args) => {
    // Map tag names to creator filters
    const creatorIds = new Set<Id<"creators">>();

    // Handle UGC Accelerator tag
    if (args.tags.includes("UGC Accelerator")) {
      const ugcAcceleratorCreators = await ctx.db
        .query("creators")
        .withIndex("by_isUGCAcceleratorMember", (q) =>
          q.eq("isUGCAcceleratorMember", true),
        )
        .collect();
      for (const creator of ugcAcceleratorCreators) {
        creatorIds.add(creator._id);
      }
    }
    // Handle Creator Partner tag
    if (args.tags.includes("Creator Partner")) {
      const creatorPartnerCreators = await ctx.db
        .query("creators")
        .withIndex("by_isCreatorPartner", (q) => q.eq("isCreatorPartner", true))
        .collect();
      for (const creator of creatorPartnerCreators) {
        creatorIds.add(creator._id);
      }
    }
    // Handle CiR tag
    if (args.tags.includes("CiR")) {
      const ciRCreators = await ctx.db
        .query("creators")
        .withIndex("by_isCiR", (q) => q.eq("isCiR", true))
        .collect();
      for (const creator of ciRCreators) {
        creatorIds.add(creator._id);
      }
    }

    // Get all contracts for the selected creators (across all campaigns)
    const contracts: Doc<"creatorContracts">[] = [];
    for (const creatorId of creatorIds) {
      const creatorContracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creatorId))
        .collect();
      contracts.push(...creatorContracts);
    }

    // Group contracts by creator
    const contractsByCreator = new Map<
      Id<"creators">,
      Doc<"creatorContracts">[]
    >();
    for (const contract of contracts) {
      const existingContracts = contractsByCreator.get(contract.creatorId);
      if (existingContracts) {
        existingContracts.push(contract);
      } else {
        contractsByCreator.set(contract.creatorId, [contract]);
      }
    }

    // Get video project stats per creator
    const stats: Array<{
      creatorId: Id<"creators">;
      creatorName: string;
      avatarUrl: string | null;
      totalProjects: number;
      teamReviewing: number;
      brandReviewing: number;
      needsCreatorReview: number;
      published: number;
      brandCounts: Array<{
        appId: Id<"apps">;
        appName: string;
        totalProjects: number;
        teamReviewing: number;
        brandReviewing: number;
        needsCreatorReview: number;
        published: number;
      }>;
    }> = [];

    for (const [creatorId, creatorContracts] of contractsByCreator.entries()) {
      // Get creator info
      const creator = await ctx.db.get(creatorId);
      if (!creator) continue;
      const user = await ctx.db.get(creator.userId);
      if (!user) continue;

      let totalProjects = 0;
      let teamReviewing = 0;
      let brandReviewing = 0;
      let needsCreatorReview = 0;
      let published = 0;

      // Track projects by app/brand with full breakdown
      const brandProjectCounts = new Map<
        Id<"apps">,
        {
          appName: string;
          totalProjects: number;
          teamReviewing: number;
          brandReviewing: number;
          needsCreatorReview: number;
          published: number;
        }
      >();

      // Get all video projects for all contracts of this creator
      for (const contract of creatorContracts) {
        const app = await ctx.db.get(contract.appId);
        const appName = app?.name || "Unknown App";

        const videoProjects = await ctx.db
          .query("creatorVideoProjects")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        // Initialize brand stats if not exists
        const existing = brandProjectCounts.get(contract.appId);
        if (!existing) {
          brandProjectCounts.set(contract.appId, {
            appName,
            totalProjects: 0,
            teamReviewing: 0,
            brandReviewing: 0,
            needsCreatorReview: 0,
            published: 0,
          });
        }

        const brandStats = brandProjectCounts.get(contract.appId);
        if (!brandStats) continue;

        for (const project of videoProjects) {
          totalProjects++;
          brandStats.totalProjects++;

          // Check if published (has contractVideoId and linked contract video with approved status)
          if (project.contractVideoId) {
            const contractVideo = await ctx.db.get(project.contractVideoId);
            if (contractVideo && contractVideo.status === "approved") {
              published++;
              brandStats.published++;
            }
          }

          // Get latest version status to check review states
          const latestVersion = await ctx.db
            .query("creatorVideoVersion")
            .withIndex("by_project", (q) => q.eq("projectId", project._id))
            .order("desc")
            .first();

          const status = latestVersion?.status || "draft";

          // Team Reviewed: count projects that have been reviewed by team
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            teamReviewing++;
            brandStats.teamReviewing++;
          }

          // Brand Reviewed: count projects that have been reviewed by brand
          // (has received feedback - approved or rejected status)
          if (status === "approved" || status === "rejected") {
            brandReviewing++;
            brandStats.brandReviewing++;
          }

          // Needs Creator Review: count projects that have been rejected
          // (team_rejected, needs_review, or rejected status - needs creator to revise)
          if (
            status === "team_rejected" ||
            status === "needs_review" ||
            status === "rejected"
          ) {
            needsCreatorReview++;
            brandStats.needsCreatorReview++;
          }
        }
      }

      stats.push({
        creatorId,
        creatorName: user.name || "Unknown Creator",
        avatarUrl: user.image || null,
        totalProjects,
        teamReviewing,
        brandReviewing,
        needsCreatorReview,
        published,
        brandCounts: Array.from(brandProjectCounts.entries()).map(
          ([appId, data]) => ({
            appId,
            appName: data.appName,
            totalProjects: data.totalProjects,
            teamReviewing: data.teamReviewing,
            brandReviewing: data.brandReviewing,
            needsCreatorReview: data.needsCreatorReview,
            published: data.published,
          }),
        ),
      });
    }

    return stats;
  },
});

export const getAllAppsCampaignsAggregateStats = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get all apps where user is a founder
    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    if (appFounders.length === 0) {
      return {
        totalViews: 0,
        videosByPlatform: {},
        uniqueCreatorsByType: {
          CiR: 0,
          influencer: 0,
          challenge: 0,
        },
        totalUniqueCreators: 0,
        campaignStats: [],
        topContent: [],
      };
    }

    const appIds = appFounders.map((f) => f.appId);

    // Get all campaigns for all apps
    const allCampaigns: Doc<"campaigns">[] = [];
    for (const appId of appIds) {
      const campaigns = await ctx.db
        .query("campaigns")
        .withIndex("by_app", (q) => q.eq("appId", appId))
        .collect();
      allCampaigns.push(...campaigns);
    }

    // Get all contracts for all apps
    const allContracts: Doc<"creatorContracts">[] = [];
    for (const appId of appIds) {
      const contracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_app", (q) => q.eq("appId", appId))
        .collect();
      allContracts.push(...contracts);
    }

    // Get all videos for all contracts
    const allVideos: Doc<"contractVideos">[] = [];
    for (const contract of allContracts) {
      const videos = await ctx.db
        .query("contractVideos")
        .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
        .collect();
      allVideos.push(...videos);
    }

    // Filter to only approved videos for view calculations
    const approvedVideosForStats = allVideos.filter(
      (video) => video.status === "approved",
    );

    // Calculate total views across all campaigns (approved videos only)
    const totalViews = approvedVideosForStats.reduce(
      (sum, video) => sum + (video.views || 0),
      0,
    );

    // Calculate videos by platform (approved videos only)
    const videosByPlatform: Record<string, number> = {};
    for (const video of approvedVideosForStats) {
      const platform = video.platform || "unknown";
      videosByPlatform[platform] = (videosByPlatform[platform] || 0) + 1;
    }

    // Calculate unique creators by campaign type
    const creatorsByCampaignType: Record<string, Set<string>> = {
      CiR: new Set(),
      influencer: new Set(),
      challenge: new Set(),
    };

    // Create a map of campaign ID to campaign type
    const campaignTypeMap = new Map<
      string,
      "CiR" | "influencer" | "challenge"
    >();
    for (const campaign of allCampaigns) {
      campaignTypeMap.set(campaign._id, campaign.type);
    }

    // Group creators by campaign type
    for (const contract of allContracts) {
      const campaignType = campaignTypeMap.get(contract.campaignId);
      if (campaignType && creatorsByCampaignType[campaignType]) {
        creatorsByCampaignType[campaignType].add(contract.creatorId);
      }
    }

    // Calculate total unique creators across all types (deduplicated)
    const allUniqueCreators = new Set<string>();
    for (const contract of allContracts) {
      allUniqueCreators.add(contract.creatorId);
    }

    // Convert Sets to counts
    const uniqueCreatorsByType: Record<string, number> = {
      CiR: creatorsByCampaignType.CiR.size,
      influencer: creatorsByCampaignType.influencer.size,
      challenge: creatorsByCampaignType.challenge.size,
    };

    // Calculate per-campaign stats with app info
    const campaignStats: Array<{
      campaignId: string;
      campaignName: string;
      appId: string;
      appName: string;
      totalViews: number;
      totalVideos: number;
      videosByPlatform: Record<string, number>;
      uniqueCreators: number;
      topPerformers: Array<{
        creatorId: string;
        name: string;
        avatarUrl: string | null;
        totalViews: number;
        totalLikes: number;
        totalVideos: number;
      }>;
    }> = [];

    for (const campaign of allCampaigns) {
      // Get app info
      const app = await ctx.db.get(campaign.appId as Id<"apps">);
      if (!app) continue;

      // Get contracts for this campaign
      const campaignContracts = allContracts.filter(
        (contract) => contract.campaignId === campaign._id,
      );

      // Get videos for this campaign
      const campaignVideos: Doc<"contractVideos">[] = [];
      for (const contract of campaignContracts) {
        const videos = await ctx.db
          .query("contractVideos")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();
        campaignVideos.push(...videos);
      }

      // Filter to only approved videos for this campaign
      const approvedCampaignVideos = campaignVideos.filter(
        (video) => video.status === "approved",
      );

      // Calculate views for this campaign (approved videos only)
      const campaignViews = approvedCampaignVideos.reduce(
        (sum, video) => sum + (video.views || 0),
        0,
      );

      // Calculate videos by platform for this campaign (approved videos only)
      const campaignVideosByPlatform: Record<string, number> = {};
      for (const video of approvedCampaignVideos) {
        const platform = video.platform || "unknown";
        campaignVideosByPlatform[platform] =
          (campaignVideosByPlatform[platform] || 0) + 1;
      }

      // Calculate unique creators for this campaign
      const campaignUniqueCreators = new Set<string>();
      for (const contract of campaignContracts) {
        campaignUniqueCreators.add(contract.creatorId);
      }

      // Calculate top 3 performers (creators with most views)
      const creatorStatsMap = new Map<
        string,
        {
          creatorId: string;
          totalViews: number;
          totalLikes: number;
          totalVideos: number;
        }
      >();

      for (const contract of campaignContracts) {
        // Get videos for this contract (approved only)
        const contractVideos = approvedCampaignVideos.filter(
          (v) => v.contractId === contract._id,
        );

        if (contractVideos.length === 0) continue;

        const totalViews = contractVideos.reduce(
          (sum, v) => sum + (v.views || 0),
          0,
        );
        const totalLikes = contractVideos.reduce(
          (sum, v) => sum + (v.likes || 0),
          0,
        );

        creatorStatsMap.set(contract.creatorId, {
          creatorId: contract.creatorId,
          totalViews,
          totalLikes,
          totalVideos: contractVideos.length,
        });
      }

      // Get top 3 creators by views
      const topPerformersData: Array<{
        creatorId: string;
        name: string;
        avatarUrl: string | null;
        totalViews: number;
        totalLikes: number;
        totalVideos: number;
      }> = [];

      const sortedCreators = Array.from(creatorStatsMap.entries())
        .sort((a, b) => b[1].totalViews - a[1].totalViews)
        .slice(0, 3);

      for (const [creatorId, stats] of sortedCreators) {
        const creator = await ctx.db.get(creatorId as Id<"creators">);
        if (!creator) continue;

        const user = await ctx.db.get(creator.userId);
        if (!user) continue;

        topPerformersData.push({
          creatorId,
          name: user.name || "Unknown Creator",
          avatarUrl: user.image || null,
          totalViews: stats.totalViews,
          totalLikes: stats.totalLikes,
          totalVideos: stats.totalVideos,
        });
      }

      campaignStats.push({
        campaignId: campaign._id,
        campaignName: campaign.name,
        appId: campaign.appId,
        appName: app.name,
        totalViews: campaignViews,
        totalVideos: approvedCampaignVideos.length,
        videosByPlatform: campaignVideosByPlatform,
        uniqueCreators: campaignUniqueCreators.size,
        topPerformers: topPerformersData,
      });
    }

    // Sort campaigns by total views (top performing)
    campaignStats.sort((a, b) => b.totalViews - a.totalViews);

    // Calculate top 5 highest performing content across all campaigns
    // Use already filtered approved videos
    // Sort by views descending and take top 5
    const topVideos = approvedVideosForStats
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5);

    // Get creator and video details for top videos
    const topContent: Array<{
      videoId: string;
      videoTitle: string;
      platform: string;
      views: number;
      likes: number;
      creatorId: string;
      creatorName: string;
      creatorAvatarUrl: string | null;
      campaignId: string;
      campaignName: string;
      appId: string;
      appName: string;
    }> = [];

    for (const video of topVideos) {
      // Get contract to find creator and campaign
      const contract = allContracts.find((c) => c._id === video.contractId);
      if (!contract) continue;

      // Get creator
      const creator = await ctx.db.get(contract.creatorId as Id<"creators">);
      if (!creator) continue;

      // Get creator user profile
      const creatorUser = await ctx.db.get(creator.userId);
      if (!creatorUser) continue;

      // Get campaign
      const campaign = await ctx.db.get(contract.campaignId as Id<"campaigns">);
      if (!campaign) continue;

      // Get app
      const app = await ctx.db.get(campaign.appId as Id<"apps">);
      if (!app) continue;

      topContent.push({
        videoId: video._id,
        videoTitle: video.title || "Untitled Video",
        platform: video.platform || "unknown",
        views: video.views || 0,
        likes: video.likes || 0,
        creatorId: contract.creatorId,
        creatorName: creatorUser.name || "Unknown Creator",
        creatorAvatarUrl: creatorUser.image || null,
        campaignId: campaign._id,
        campaignName: campaign.name,
        appId: app._id,
        appName: app.name,
      });
    }

    return {
      totalViews,
      videosByPlatform,
      uniqueCreatorsByType,
      totalUniqueCreators: allUniqueCreators.size,
      campaignStats,
      topContent,
    };
  },
});

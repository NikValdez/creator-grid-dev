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

    if (campaign?.manualVideoReviewRequired) {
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

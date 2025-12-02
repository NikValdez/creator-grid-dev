import { ConvexError, v } from "convex/values";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { Id } from "./_generated/dataModel";
import Stripe from "stripe";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { paginationOptsValidator } from "convex/server";

export const getCampaignFoundersByCampaignId = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", app._id))
      .collect();

    const foudersWithUserInfo = await Promise.all(
      founders.map(async (founder) => {
        const user = await ctx.db.get(founder.userId);
        if (!user) {
          throw new ConvexError("User not found");
        }
        return { ...founder, user };
      }),
    );

    return foudersWithUserInfo;
  },
});

export const getCampaign = query({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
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

    let isCampaignFounderOrCampaignCreator = false;

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", app._id),
      )
      .first();

    if (appFounder) {
      isCampaignFounderOrCampaignCreator = true;
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", user))
      .first();

    if (creator) {
      const campaignCreator = await ctx.db
        .query("creatorContracts")
        .withIndex("by_campaign_and_creator", (q) =>
          q.eq("campaignId", args.campaignId).eq("creatorId", creator._id),
        )
        .first();

      if (campaignCreator) {
        isCampaignFounderOrCampaignCreator = true;
      }
    }

    if (!isCampaignFounderOrCampaignCreator) {
      throw new ConvexError("Not campaign founder or campaign creator");
    }

    return {
      ...campaign,
      app,
    };
  },
});

export const getAllCampaigns = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);
    if (!user) {
      throw new ConvexError("Unauthorized");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", app._id),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.db
      .query("campaigns")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();
  },
});

export const getCampaigns = query({
  args: {
    appId: v.id("apps"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("Unauthorized");
    }

    const campaigns = await ctx.db
      .query("campaigns")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .order("desc")
      .paginate(args.paginationOpts);

    const campaignsWithCreatorContracts = await Promise.all(
      campaigns.page.map(async (campaign) => {
        let creatorContracts = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign", (q) => q.eq("campaignId", campaign._id))
          .collect();

        // Calculate detailed stats for CreatorGrid team
        const enrolledCreatorsCount = creatorContracts.filter(
          (contract) => contract.status !== "pendingApproval",
        ).length;

        let submittedCreatorsCount: number | null = null;
        if (campaign.manualVideoReviewRequired) {
          const creatorsWithSubmissions = new Set();
          for (const contract of creatorContracts) {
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

              if (latestVersion && latestVersion.status !== "draft") {
                creatorsWithSubmissions.add(contract.creatorId);
                break;
              }
            }
          }
          submittedCreatorsCount = creatorsWithSubmissions.size;
        }

        // Single pass to check for approved videos - collect both creators and contracts
        const creatorsWithApprovedVideos = new Set();
        const contractsWithApprovedVideos = new Set();

        for (const contract of creatorContracts) {
          let hasApprovedVideo = false;

          // Check for approved contractVideos
          const approvedVideo = await ctx.db
            .query("contractVideos")
            .withIndex("by_contract_and_status", (q) =>
              q.eq("contractId", contract._id).eq("status", "approved"),
            )
            .first();

          if (approvedVideo) {
            hasApprovedVideo = true;
          } else {
            // Check for approved creatorVideoProjects
            const videoProjects = await ctx.db
              .query("creatorVideoProjects")
              .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
              .collect();

            for (const project of videoProjects) {
              const approvedVersion = await ctx.db
                .query("creatorVideoVersion")
                .withIndex("by_project_and_status", (q) =>
                  q.eq("projectId", project._id).eq("status", "approved"),
                )
                .first();

              if (approvedVersion) {
                hasApprovedVideo = true;
                break;
              }
            }
          }

          if (hasApprovedVideo) {
            creatorsWithApprovedVideos.add(contract.creatorId);
            contractsWithApprovedVideos.add(contract._id);
          }
        }

        const approvedCreatorsCount = creatorsWithApprovedVideos.size;

        // Filter contracts if teamVideoReviewRequired
        if (campaign.teamVideoReviewRequired) {
          creatorContracts = creatorContracts.filter((contract) =>
            contractsWithApprovedVideos.has(contract._id),
          );
        }
        return {
          ...campaign,
          creatorContracts,
          // Stats for CreatorGrid team
          enrolledCreatorsCount,
          submittedCreatorsCount,
          approvedCreatorsCount,
        };
      }),
    );

    return {
      ...campaigns,
      page: campaignsWithCreatorContracts,
    };
  },
});

export const createUpdateCampaign = mutation({
  args: {
    campaignId: v.optional(v.id("campaigns")),
    appId: v.id("apps"),
    name: v.string(),
    type: v.union(
      v.literal("CiR"),
      v.literal("influencer"),
      v.literal("challenge"),
    ),
    isPublic: v.boolean(),
    applicationNotRequired: v.optional(v.boolean()),
    allowedChannels: v.optional(
      v.array(
        v.union(
          v.literal("tiktok"),
          v.literal("youtube"),
          v.literal("youtube-shorts"),
          v.literal("instagram"),
        ),
      ),
    ),
    inspirationVideos: v.optional(v.array(v.string())),
    validationRequirements: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.number()),
    creatorBrief: v.optional(v.string()),
    creatorCriteria: v.optional(
      v.array(
        v.object({
          title: v.string(),
          description: v.string(),
          weight: v.optional(v.number()),
        }),
      ),
    ),
    prizePool: v.optional(v.number()),
    // Video approval workflow settings
    allowCreatorsToPostDirectlyToSocials: v.optional(v.boolean()),
    aiReviewRequired: v.optional(v.boolean()),
    teamVideoReviewRequired: v.optional(v.boolean()),
    manualVideoReviewRequired: v.optional(v.boolean()),
    budgetCpmMin: v.optional(v.number()),
    budgetCpmMax: v.optional(v.number()),
    budgetFlatFeeMin: v.optional(v.number()),
    budgetFlatFeeMax: v.optional(v.number()),
    predefinedCpm: v.optional(v.number()),
    videos: v.optional(v.array(v.union(v.string(), v.id("_storage")))),
    urls: v.optional(
      v.array(
        v.object({
          url: v.string(),
          title: v.string(),
        }),
      ),
    ),
    eligibleCountries: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("You are not the app founder");
    }

    if (args.campaignId) {
      console.log("Editing existing campaign");
      const campaign = await ctx.db.get(args.campaignId);
      if (!campaign) {
        throw new ConvexError("Campaign not found");
      }

      if (args.endDate && args.endDate < Date.now()) {
        throw new ConvexError("End date cannot be in the past");
      }

      const creatorContracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_campaign", (q) =>
          q.eq("campaignId", args.campaignId as Id<"campaigns">),
        )
        .collect();

      let latestContractEndDate = 0; // this is the latest contract end date

      for (const contract of creatorContracts) {
        if (contract.endDate && contract.endDate > latestContractEndDate) {
          latestContractEndDate = contract.endDate;
        }
      }

      if (args.endDate && args.endDate < latestContractEndDate) {
        throw new ConvexError(
          `End date cannot be before the latest contract end date of ${new Date(latestContractEndDate).toLocaleDateString()}`,
        );
      }

      // Store old end date before updating
      const oldEndDate = campaign.endDate;
      const newEndDate = args.endDate ?? campaign.endDate;

      await ctx.db.patch(args.campaignId, {
        name: args.name ?? campaign.name,
        isPublic: args.isPublic ?? campaign.isPublic,
        applicationNotRequired:
          args.applicationNotRequired ?? campaign.applicationNotRequired,
        allowedChannels: args.allowedChannels ?? campaign.allowedChannels,
        validationRequirements:
          args.validationRequirements ?? campaign.validationRequirements,
        endDate: newEndDate,
        creatorBrief: args.creatorBrief ?? campaign.creatorBrief,
        creatorCriteria: args.creatorCriteria ?? campaign.creatorCriteria,
        allowCreatorsToPostDirectlyToSocials:
          args.allowCreatorsToPostDirectlyToSocials ??
          campaign.allowCreatorsToPostDirectlyToSocials,
        aiReviewRequired: args.aiReviewRequired ?? campaign.aiReviewRequired,
        teamVideoReviewRequired:
          args.teamVideoReviewRequired ?? campaign.teamVideoReviewRequired,
        manualVideoReviewRequired:
          args.manualVideoReviewRequired ?? campaign.manualVideoReviewRequired,
        prizePool: args.prizePool ?? campaign.prizePool,
        budgetCpmMin: args.budgetCpmMin ?? campaign.budgetCpmMin,
        budgetCpmMax: args.budgetCpmMax ?? campaign.budgetCpmMax,
        budgetFlatFeeMin: args.budgetFlatFeeMin ?? campaign.budgetFlatFeeMin,
        budgetFlatFeeMax: args.budgetFlatFeeMax ?? campaign.budgetFlatFeeMax,
        predefinedCpm: args.predefinedCpm ?? campaign.predefinedCpm,
        videos: args.videos ?? campaign.videos,
        urls: args.urls ?? campaign.urls,
        inspirationVideos: args.inspirationVideos ?? campaign.inspirationVideos,
        eligibleCountries: args.eligibleCountries ?? campaign.eligibleCountries,
      });

      // If campaign end date was extended, update completed contracts
      if (
        oldEndDate &&
        newEndDate &&
        newEndDate > oldEndDate &&
        args.endDate !== undefined
      ) {
        // Helper function to check if two timestamps are on the same calendar day
        const isSameDay = (timestamp1: number, timestamp2: number): boolean => {
          const date1 = new Date(timestamp1);
          const date2 = new Date(timestamp2);
          return (
            date1.getFullYear() === date2.getFullYear() &&
            date1.getMonth() === date2.getMonth() &&
            date1.getDate() === date2.getDate()
          );
        };

        // Find and update contracts that were completed due to the old campaign end date
        for (const contract of creatorContracts) {
          if (
            contract.status === "completed" &&
            contract.endDate &&
            isSameDay(contract.endDate, oldEndDate)
          ) {
            console.log(
              `Reactivating contract ${contract._id} due to campaign end date extension`,
            );
            await ctx.db.patch(contract._id, {
              endDate: newEndDate,
              status: "active",
            });
          }
        }

        // Also reactivate the campaign if it was ended and the new end date is in the future
        if (campaign.status === "ended" && newEndDate > Date.now()) {
          console.log(
            `Reactivating campaign ${args.campaignId} due to end date extension`,
          );
          await ctx.db.patch(args.campaignId, {
            status: "active",
          });
        }
      }

      return campaign;
    } else {
      const campaign = await ctx.db.insert("campaigns", {
        appId: args.appId,
        name: args.name,
        type: args.type,
        isPublic: args.isPublic,
        applicationNotRequired: args.applicationNotRequired,
        allowedChannels: args.allowedChannels,
        validationRequirements: args.validationRequirements,
        status: "active",
        endDate: args.endDate,
        creatorBrief: args.creatorBrief,
        creatorCriteria: args.creatorCriteria,
        allowCreatorsToPostDirectlyToSocials:
          args.allowCreatorsToPostDirectlyToSocials,
        aiReviewRequired: args.aiReviewRequired,
        teamVideoReviewRequired: args.teamVideoReviewRequired,
        manualVideoReviewRequired: args.manualVideoReviewRequired,
        prizePool: args.prizePool,
        budgetCpmMin: args.budgetCpmMin,
        budgetCpmMax: args.budgetCpmMax,
        budgetFlatFeeMin: args.budgetFlatFeeMin,
        budgetFlatFeeMax: args.budgetFlatFeeMax,
        predefinedCpm: args.predefinedCpm,
        videos: args.videos,
        urls: args.urls,
        inspirationVideos: args.inspirationVideos,
        eligibleCountries: args.eligibleCountries,
      });

      return campaign;
    }
  },
});

export const endCampaign = mutation({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const creatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    let campaignHasActiveContracts = false;

    for (const contract of creatorContracts) {
      if (contract.status === "active") {
        campaignHasActiveContracts = true;
      }
    }

    if (campaignHasActiveContracts) {
      throw new ConvexError(
        "Cannot end campaign while active contracts exist. All contracts must end before the campaign can be ended.",
      );
    }

    return await ctx.db.patch(args.campaignId, {
      status: "ended",
    });
  },
});

export const deleteCampaignVideo = mutation({
  args: {
    campaignId: v.id("campaigns"),
    videoId: v.string(), // Can be storage ID or URL
    isInspirationVideo: v.optional(v.boolean()), // If true, remove from inspirationVideos instead of videos
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Check if user is a founder of this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", campaign.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError(
        "You are not authorized to delete videos from this campaign",
      );
    }

    // If it's a storage ID (not a URL), delete from storage
    if (!args.videoId.includes("http")) {
      try {
        await ctx.storage.delete(args.videoId as Id<"_storage">);
      } catch (error) {
        // Log error but don't fail the entire operation
        console.warn("Failed to delete storage file:", args.videoId, error);
      }
    }

    if (args.isInspirationVideo) {
      // Remove from campaign inspirationVideos array
      const updatedVideos = (campaign.inspirationVideos || []).filter(
        (video) => video !== args.videoId,
      );

      await ctx.db.patch(args.campaignId, {
        inspirationVideos: updatedVideos.length > 0 ? updatedVideos : undefined,
      });
    } else {
      // Remove from campaign videos array
      const updatedVideos = (campaign.videos || []).filter(
        (video) => video !== args.videoId,
      );

      await ctx.db.patch(args.campaignId, {
        videos: updatedVideos.length > 0 ? updatedVideos : undefined,
      });
    }

    return { success: true };
  },
});

export const getPublicCampaignInfo = query({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }
    const logo: string = await ctx.runQuery(internal.helpers.getAppLogo, {
      ...app,
    });

    return {
      ...campaign,
      app: {
        ...app,
        logo,
      },
    };
  },
});

export const getCampaignInternal = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.campaignId);
  },
});

export const getCampaignByContractId = internalQuery({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }
    const campaign = await ctx.db.get(contract.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }
    const app = await ctx.db.get(contract.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }
    const logo: string = await ctx.runQuery(internal.helpers.getAppLogo, {
      ...app,
    });

    return {
      ...campaign,
      app: {
        ...app,
        logo,
      },
    };
  },
});

export const getCampaignEditPermissions = query({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    // Check if user is authorized to view this campaign
    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", app._id),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("Unauthorized");
    }

    // Check if campaign has active creator contracts
    const creatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
      .collect();

    const hasActiveContracts = creatorContracts.some(
      (contract) => contract.status === "active",
    );

    const campaignHasEnded = campaign.status === "ended";

    // Fields are editable only if there are no active contracts and campaign hasn't ended
    const canEditRestrictedFields = !hasActiveContracts && !campaignHasEnded;

    return {
      canEditRestrictedFields,
      hasActiveContracts,
      campaignHasEnded,
      activeContractsCount: creatorContracts.filter(
        (contract) => contract.status === "active",
      ).length,
      totalContractsCount: creatorContracts.length,
    };
  },
});

export const updateAppAdditionalInfo = internalMutation({
  args: {
    appId: v.id("apps"),
    additionalInfo: v.array(
      v.object({
        title: v.string(),
        description: v.string(),
        type: v.union(v.literal("usps"), v.literal("testimonial")),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Merge the new additionalInfo with existing ones, avoiding duplicates
    const existingInfo = app.additionalInfo || [];
    const newInfo = args.additionalInfo;

    // Create a map of existing items by title and type to avoid duplicates
    const existingMap = new Map();
    existingInfo.forEach((item) => {
      existingMap.set(`${item.title}-${item.type}`, item);
    });

    // Add new items, overwriting existing ones with the same title and type
    newInfo.forEach((item) => {
      existingMap.set(`${item.title}-${item.type}`, item);
    });

    // Convert back to array
    const mergedInfo = Array.from(existingMap.values());

    await ctx.db.patch(args.appId, {
      additionalInfo: mergedInfo,
    });

    return { success: true };
  },
});

export const scrapeWebsiteForApp = mutation({
  args: {
    websiteUrl: v.string(),
    type: v.union(v.literal("usps"), v.literal("testimonial")),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Verify user is authorized to modify this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("You are not authorized to modify this app");
    }

    // Call the internal action to scrape the website
    await ctx.scheduler.runAfter(0, internal.node.scrape_website, {
      websiteUrl: args.websiteUrl,
      type: args.type,
      appId: args.appId,
    });

    return { success: true };
  },
});

export const processFileForApp = mutation({
  args: {
    fileId: v.id("_storage"),
    type: v.union(v.literal("usps"), v.literal("testimonial")),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Verify user is authorized to modify this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("You are not authorized to modify this app");
    }

    // Call the internal action to process the file
    await ctx.scheduler.runAfter(0, internal.node.process_file, {
      fileId: args.fileId,
      type: args.type,
      appId: args.appId,
    });

    return { success: true };
  },
});

export const getAppAdditionalInfo = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    return app.additionalInfo || [];
  },
});

export const updateAppAdditionalInfoFromForm = mutation({
  args: {
    appId: v.id("apps"),
    problemsSolved: v.optional(v.string()),
    customerTestimonials: v.optional(
      v.array(
        v.object({
          testimonial: v.string(),
          customerName: v.string(),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Verify user is authorized to modify this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new ConvexError("You are not authorized to modify this app");
    }

    // Helper function to check if rich text content is empty
    const isRichTextEmpty = (content: string): boolean => {
      if (!content) return true;
      const textContent = content.replace(/<[^>]*>/g, "").trim();
      return textContent === "";
    };

    // Get existing additionalInfo
    const existingInfo = app.additionalInfo || [];

    // Start with existing info, then selectively update
    let updatedInfo = [...existingInfo];

    // Update USPs if provided
    if (args.problemsSolved !== undefined) {
      // Remove existing USPs
      updatedInfo = updatedInfo.filter((item) => item.type !== "usps");

      // Add new USPs if not empty
      if (args.problemsSolved && !isRichTextEmpty(args.problemsSolved)) {
        updatedInfo.push({
          title: "What Problems Does Your Product Solve",
          description: args.problemsSolved,
          type: "usps" as const,
        });
      }
    }

    // Update testimonials if provided
    if (args.customerTestimonials !== undefined) {
      // Remove existing testimonials
      updatedInfo = updatedInfo.filter((item) => item.type !== "testimonial");

      // Add new testimonials if any exist
      if (args.customerTestimonials && args.customerTestimonials.length > 0) {
        args.customerTestimonials.forEach((testimonial) => {
          if (
            !isRichTextEmpty(testimonial.testimonial) &&
            testimonial.customerName.trim()
          ) {
            updatedInfo.push({
              title: testimonial.customerName.trim(),
              description: testimonial.testimonial,
              type: "testimonial" as const,
            });
          }
        });
      }
    }

    const mergedInfo = updatedInfo;

    await ctx.db.patch(args.appId, {
      additionalInfo: mergedInfo.length > 0 ? mergedInfo : undefined,
    });

    return { success: true };
  },
});

export const checkCreatorEligibilityForCampaign = action({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    eligible: boolean;
    reason?: string;
    creatorCountry?: string;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { eligible: false, reason: "User not authenticated" };
    }

    try {
      // Get campaign
      const campaign = await ctx.runQuery(
        internal.campaigns.getCampaignInternal,
        {
          campaignId: args.campaignId,
        },
      );

      if (!campaign) {
        return { eligible: false, reason: "Campaign not found" };
      }

      // If no eligible countries specified, allow all countries (backward compatibility)
      if (
        !campaign.eligibleCountries ||
        campaign.eligibleCountries.length === 0
      ) {
        return { eligible: true };
      }

      // Get creator
      const creator = await ctx.runQuery(
        internal.creators.getCreatorInternalByUserId,
        { userId },
      );

      if (!creator) {
        return { eligible: false, reason: "Creator profile not found" };
      }

      // Get Stripe Connect account
      const stripeConnectAccount = await ctx.runQuery(
        internal.stripe.getStripeConnectAccountByCreatorId,
        { creatorId: creator._id },
      );

      if (!stripeConnectAccount) {
        return { eligible: false, reason: "No payment account found" };
      }

      // Get Stripe account details to check country
      const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeSecretKey) {
        return { eligible: false, reason: "Stripe configuration error" };
      }

      const stripe = new Stripe(stripeSecretKey || "", {
        apiVersion: "2024-06-20",
        typescript: true,
      });

      const accountData = await stripe.accounts.retrieve(
        stripeConnectAccount.accountId,
      );

      if (!accountData.country) {
        return { eligible: false, reason: "Country information not available" };
      }

      // Check if creator's country is in the eligible countries list
      const isEligible: boolean = campaign.eligibleCountries.includes(
        accountData.country,
      );

      return {
        eligible: isEligible,
        reason: isEligible
          ? undefined
          : "This campaign is not available to creators from your region",
        creatorCountry: accountData.country,
      };
    } catch (error) {
      console.error("Error checking creator eligibility:", error);
      return { eligible: false, reason: "Error checking eligibility" };
    }
  },
});

export const getAllCampaignsForTeam = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get all campaigns across all apps
    // This is for team members who should have access to all campaigns
    const allCampaigns = await ctx.db.query("campaigns").collect();

    // Get app info for each campaign
    const campaignsWithApp = await Promise.all(
      allCampaigns.map(async (campaign) => {
        const app = await ctx.db.get(campaign.appId);
        return {
          ...campaign,
          app: app
            ? {
                _id: app._id,
                name: app.name,
              }
            : null,
        };
      }),
    );

    // Sort by creation time, most recent first
    return campaignsWithApp.sort((a, b) => b._creationTime - a._creationTime);
  },
});

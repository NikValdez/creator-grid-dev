import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

/**
 * Get onboarding status for a creator
 * Efficiently checks video upload/publish status across all contracts
 */
export const getCreatorOnboardingStatus = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return {
        hasUploadedVideo: false,
        hasPublishedVideo: false,
        hasJoinedCampaign: false,
      };
    }

    // Get the creator profile
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      return {
        hasUploadedVideo: false,
        hasPublishedVideo: false,
        hasJoinedCampaign: false,
      };
    }

    // Get latest 20 contracts for this creator
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .order("desc")
      .take(20);

    const hasJoinedCampaign = contracts.length > 0;

    // Early return if no contracts
    if (contracts.length === 0) {
      return {
        hasUploadedVideo: false,
        hasPublishedVideo: false,
        hasJoinedCampaign: false,
      };
    }

    let hasUploadedVideo = false;
    let hasPublishedVideo = false;

    // Iterate through contracts and stop early when both conditions are met
    for (const contract of contracts) {
      // Skip if we've already found both
      if (hasUploadedVideo && hasPublishedVideo) {
        break;
      }

      if (!hasUploadedVideo) {
        // Get video projects for this contract
        const videoProjects = await ctx.db
          .query("creatorVideoProjects")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        if (videoProjects.length > 0) {
          hasUploadedVideo = true;
        }
      }

      if (!hasPublishedVideo) {
        const contractVideos = await ctx.db
          .query("contractVideos")
          .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
          .collect();

        if (contractVideos.some((video) => video.status === "approved")) {
          hasPublishedVideo = true;
          hasUploadedVideo = true;
          break;
        }
      }
    }

    return {
      hasUploadedVideo,
      hasPublishedVideo,
      hasJoinedCampaign,
    };
  },
});

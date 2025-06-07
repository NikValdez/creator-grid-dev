import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";

import { VideoStats } from "./socials";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

// We ask for the accountType because we want to show the
// appropriate data on the frontend. If we don't get the accountType,
// we may allow the user to see something only his founder account should see and vice versa.
// Even though the user should have access to both, we want to show the appropriate data.
export const isAppFounderOrAppCreator = query({
  args: {
    accountType: v.union(v.literal("creator"), v.literal("founder")),
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return false;
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    if (args.accountType === "creator") {
      const creator = await ctx.db
        .query("creators")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();

      if (!creator) {
        throw new ConvexError("Creator not found");
      }

      const isAppCreator = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator_and_app", (q) =>
          q.eq("creatorId", creator._id).eq("appId", args.appId as Id<"apps">),
        )
        .first();

      return isAppCreator ? isAppCreator.creatorId : false;
    } else {
      const isAppFounder = await ctx.db
        .query("appFounders")
        .withIndex("by_user_and_app", (q) =>
          q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
        )
        .first();

      return isAppFounder ? isAppFounder.userId : false;
    }
  },
});

export const calculateVideoRequirements = (
  contract: Doc<"creatorContracts">,
  videos: Doc<"contractVideos">[],
) => {
  // Use legacy field if available
  if (contract.requiredVideoCount) {
    return {
      totalRequired: contract.requiredVideoCount,
      postsLeft: Math.max(0, contract.requiredVideoCount - videos.length),
    };
  }

  // Use new requiredVideos structure
  if (contract.requiredVideos) {
    const { count, duration } = contract.requiredVideos;
    const contractDurationInDays = Math.ceil(
      (contract.endDate - contract.startDate) / (1000 * 60 * 60 * 24),
    );
    const numberOfPeriods = Math.ceil(contractDurationInDays / duration);
    const totalRequired = numberOfPeriods * count;
    return {
      totalRequired,
      postsLeft: Math.max(0, totalRequired - videos.length),
    };
  }

  // If neither field is set, return null to indicate no requirement
  return null;
};

export const calculateVideoEarnings = (
  contract: Doc<"creatorContracts">,
  stats: VideoStats,
) => {
  const flatFee = contract.flatFee?.perVideo ?? contract.flatFeePerVideo ?? 0;
  const cpm =
    contract.cpmRate?.type === "perVideo"
      ? contract.cpmRate.rate
      : (contract.cpm ?? 0);
  const maxPayout =
    contract.cpmRate?.maxPayout ?? contract.maximumPaymentCapPerVideo ?? 0;
  const hasAchievedMinimumViewsForVideo =
    stats.views >=
    (contract.minimumViewsRequiredPerVideo ?? contract.cpmRate?.threshold ?? 0);

  if (!hasAchievedMinimumViewsForVideo) {
    return 0;
  }

  const earnings = maxPayout
    ? Math.min(flatFee + (cpm * stats.views) / 1000, maxPayout)
    : flatFee + (cpm * stats.views) / 1000;

  return isNaN(earnings) ? 0 : earnings;
};

export function calculateEarningsForContract(
  contract: Doc<"creatorContracts">,
  videos: Doc<"contractVideos">[],
) {
  const daysSinceContractHasStarted = Math.floor(
    (Date.now() - contract.startDate) / (1000 * 60 * 60 * 24),
  );
  const daysSinceContractHasEnded = Math.floor(
    (contract.endDate - contract.startDate) / (1000 * 60 * 60 * 24),
  );
  const daysToCalculate = Math.min(
    daysSinceContractHasStarted,
    daysSinceContractHasEnded,
  );

  const earningsFlatFee = contract.flatFee?.timePeriod
    ? daysToCalculate >= contract.flatFee.timePeriod.days
      ? Math.floor(daysToCalculate / contract.flatFee.timePeriod.days) *
        contract.flatFee.timePeriod.amount
      : 0
    : 0;

  const earningsPerVideoBonus =
    (contract.flatFee?.perVideo ?? contract.flatFeePerVideo ?? 0) *
    videos.length;

  const viewsSoFarAcrossAllVideos = videos.reduce((acc, video) => {
    if (video.views) {
      return acc + video.views;
    }
    return acc;
  }, 0);

  const earningsCPM =
    contract.cpmRate?.type === "perVideo" || contract.cpm
      ? videos.reduce((acc, video) => {
          if (video.earnings) {
            return acc + video.earnings;
          }
          return acc;
        }, 0)
      : contract.cpmRate?.type === "totalViews"
        ? viewsSoFarAcrossAllVideos > contract.cpmRate.threshold
          ? contract.cpmRate.rate * viewsSoFarAcrossAllVideos
          : 0
        : 0;

  return {
    earningsFlatFee,
    earningsPerVideoBonus,
    earningsCPM,
  };
}

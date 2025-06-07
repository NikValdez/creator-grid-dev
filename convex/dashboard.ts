import { ConvexError, v } from "convex/values";
import {
  calculateEarningsForContract,
  calculateVideoRequirements,
} from "./helpers";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

export const getCreatorDashboard = query({
  args: {
    contractId: v.optional(v.id("creatorContracts")),
  },
  handler: async (ctx, args) => {
    if (!args.contractId) {
      return {
        videos: [],
        earningsFlatFee: 0,
        earningsPerVideoBonus: 0,
        earningsCPM: 0,
        totalRequiredVideos: null,
        postsLeft: null,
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
      .withIndex("by_app_and_creator", (q) =>
        q
          .eq("appId", contract.appId as Id<"apps">)
          .eq("creatorId", creator._id),
      )
      .collect();

    const { earningsFlatFee, earningsPerVideoBonus, earningsCPM } =
      calculateEarningsForContract(contract, videos);

    const videoRequirements = calculateVideoRequirements(contract, videos);

    return {
      videos,
      earningsFlatFee,
      earningsPerVideoBonus,
      earningsCPM,
      totalRequiredVideos: videoRequirements?.totalRequired ?? null,
      postsLeft: videoRequirements?.postsLeft ?? null,
      daysLeftUntilContractEnds: Math.max(
        0,
        Math.floor((contract.endDate - Date.now()) / (1000 * 60 * 60 * 24)),
      ),
    };
  },
});

export const getAppFoundersDashboard = query({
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

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const appCreatorContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const unpaidCreatorContracts = appCreatorContracts.filter(
      (contract) => !contract.paidAmount && contract.endDate < Date.now(),
    );

    let unpaidCreatorContractsToPay = 0;
    for (const contract of unpaidCreatorContracts) {
      const { earningsFlatFee, earningsPerVideoBonus, earningsCPM } =
        calculateEarningsForContract(
          contract,
          videos.filter((video) => video.contractId === contract._id),
        );
      unpaidCreatorContractsToPay +=
        earningsFlatFee + earningsPerVideoBonus + earningsCPM;
    }

    const allCreators = await Promise.all(
      [...new Set(appCreatorContracts.map((contract) => contract.creatorId))]
        .sort((a, b) => {
          // Get contracts for both creators
          const contractA = appCreatorContracts.find((c) => c.creatorId === a);
          const contractB = appCreatorContracts.find((c) => c.creatorId === b);

          // Active contracts should be first
          if (contractA?.status === "active" && contractB?.status !== "active")
            return -1;
          if (contractA?.status !== "active" && contractB?.status === "active")
            return 1;

          // If same status, maintain stable sort
          return 0;
        })
        .map(async (creatorId) => {
          const creator = await ctx.db.get(creatorId);
          if (!creator) return null;
          const creatorProfile = await ctx.db.get(creator.userId);
          if (!creatorProfile) return null;
          return {
            ...creator,
            name: creatorProfile.name,
            contract: appCreatorContracts.find(
              (contract) => contract.creatorId === creatorId,
            ),
          };
        }),
    ).then((creators) =>
      creators.filter(
        (creator): creator is NonNullable<typeof creator> => creator !== null,
      ),
    );

    return {
      videos,
      unpaidCreatorContractsToPay,
      allCreators,
    };
  },
});

export const getCreatorApps = query({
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

    const appsWithContracts = await Promise.all(
      creatorContracts.map(async (contract) => {
        const app = await ctx.db.get(contract.appId);
        if (!app) return null;
        return {
          appInfo: app,
          contract: contract,
        };
      }),
    );

    const formattedApps = await Promise.all(
      appsWithContracts
        .filter((app): app is NonNullable<typeof app> => app !== null)
        .map(async (appWithContract) => ({
          _id: appWithContract.appInfo._id,
          name: appWithContract.appInfo.name,
          description: appWithContract.appInfo.description,
          website: appWithContract.appInfo.website,
          logo:
            appWithContract.appInfo.logo?.includes("https") ||
            !appWithContract.appInfo.logo
              ? appWithContract.appInfo.logo
              : ((await ctx.storage.getUrl(
                  appWithContract.appInfo.logo as Id<"_storage">,
                )) ??
                `https://api.dicebear.com/9.x/shapes/svg?seed=${appWithContract.appInfo._id}`),
          iosAppStoreLink: appWithContract.appInfo.iosAppStoreLink,
          androidAppStoreLink: appWithContract.appInfo.androidAppStoreLink,
          status: appWithContract.appInfo.status,
          contract: appWithContract.contract,
        })),
    );

    return formattedApps;
  },
});

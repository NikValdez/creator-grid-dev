import { ConvexError, v } from "convex/values";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

export const getCreatorDashboard = query({
  args: {
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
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

    // TODO: potential performance issues
    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_creator_and_postDate", (q) =>
        q
          .eq("creatorId", creator._id)
          .gte("postDate", args.startDate)
          .lte("postDate", args.endDate),
      )
      .collect();

    //TODO: decide if we should show earnings irrelevant of whether or not they've been paid out
    const earnings = videos.reduce(
      (acc, video) => acc + (video.earnings ?? 0),
      0,
    );

    const totalPosts = videos.length;
    const dateRangeActiveApps = await Promise.all(
      (
        await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
          .filter((q) =>
            q.or(
              // Case 1: Contract overlaps with date range
              q.and(
                q.lte(q.field("startDate"), args.endDate),
                q.gte(q.field("endDate"), args.startDate),
              ),
              // Case 2: Contract is contained within date range
              q.and(
                q.gte(q.field("startDate"), args.startDate),
                q.lte(q.field("endDate"), args.endDate),
              ),
            ),
          )
          .collect()
      ).map(async (contract) => {
        const app = await ctx.db.get(contract.appId);
        if (!app) return null;

        return {
          contract,
          app: {
            _id: app._id,
            name: app.name,
          },
        };
      }),
    ).then((results) =>
      results.filter((r): r is NonNullable<typeof r> => r !== null),
    );

    const currentActiveApps = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", "active"),
      )
      .collect();

    // Fetch app details for each active app
    const appDetailsPromises = currentActiveApps.map(async (contract) => {
      const app = await ctx.db.get(contract.appId);
      if (!app) return null;

      // Count videos for this specific app's contract
      const appVideos = videos.filter(
        (video) =>
          video.contractId === contract._id &&
          video.postDate &&
          video.postDate >= contract.startDate &&
          video.postDate <= contract.endDate,
      );

      return {
        contract,
        app: {
          id: app._id,
          name: app.name,
          description: app.description,
        },
        progress: {
          required: isNaN(
            Math.ceil(
              ((contract.endDate - contract.startDate) /
                ((contract.requiredVideos?.duration ?? 0) *
                  24 *
                  60 *
                  60 *
                  1000)) *
                (contract.requiredVideos?.count ?? 0),
            ),
          )
            ? 0
            : Math.ceil(
                ((contract.endDate - contract.startDate) /
                  ((contract.requiredVideos?.duration ?? 0) *
                    24 *
                    60 *
                    60 *
                    1000)) *
                  (contract.requiredVideos?.count ?? 0),
              ),
          completed: appVideos.length,
        },
      };
    });

    const appsWithProgress = (await Promise.all(appDetailsPromises)).filter(
      (result): result is NonNullable<typeof result> => result !== null,
    );

    return {
      videos,
      earnings,
      totalPosts,
      activeApps: appsWithProgress,
      dateRangeActiveApps,
    };
  },
});

export const getAppFoundersDashboard = query({
  args: {
    appId: v.optional(v.id("apps")),
    startDate: v.number(),
    endDate: v.number(),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return {
        videos: [],
        totalToPay: 0,
        activeCreators: [],
      };
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_app_and_postDate", (q) =>
        q
          .eq("appId", args.appId as Id<"apps">)
          .gte("postDate", args.startDate)
          .lte("postDate", args.endDate),
      )
      .collect();

    const totalToPay = videos
      .filter((video) => !video.isPaid && video.earnings)
      .reduce((acc, video) => acc + (video.earnings ?? 0), 0);
    const activeCreators = await Promise.all(
      [...new Set(videos.map((video) => video.creatorId))].map(
        async (creatorId) => {
          const creator = await ctx.db.get(creatorId);
          if (!creator) return null;
          const creatorProfile = await ctx.db.get(creator.userId);
          if (!creatorProfile) return null;
          return {
            ...creator,
            name: creatorProfile.name,
          };
        },
      ),
    ).then((creators) =>
      creators.filter(
        (creator): creator is NonNullable<typeof creator> => creator !== null,
      ),
    );

    return {
      videos,
      totalToPay,
      activeCreators,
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

    const creatorApps = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", "active"),
      )
      .collect();

    const appDetails = await Promise.all(
      creatorApps.map(async (app) => {
        return await ctx.db.get(app.appId);
      }),
    );

    const formattedApps = appDetails
      .filter((app): app is NonNullable<typeof app> => app !== null)
      .map((app) => ({
        _id: app._id,
        name: app.name,
        description: app.description,
        website: app.website,
        iosAppStoreLink: app.iosAppStoreLink,
        androidAppStoreLink: app.androidAppStoreLink,
        status: app.status,
      }));

    return formattedApps;
  },
});

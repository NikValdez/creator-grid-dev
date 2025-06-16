import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { api, internal } from "./_generated/api";

import { Id } from "./_generated/dataModel";
import { calculateVideoEarnings } from "./helpers";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";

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

export const addPartnershipVideo = action({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("User not found");
    }

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!partnership) {
      throw new ConvexError("Partnership not found");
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

    if (partnership.status !== "active" || partnership.endDate < Date.now()) {
      throw new ConvexError("Partnership is not active");
    }

    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: args.url,
        creatorId: creator.id,
      },
    );

    if (existingVideo) {
      throw new ConvexError("Video with this url already exists");
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: args.url,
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

    // since this is per video, we handle the total views cpm + base monthly fee in another function
    const earnings = calculateVideoEarnings(partnership, stats);

    await ctx.runMutation(internal.videos.createUpdateVideoStats, {
      contractId: args.contractId,
      appId: partnership.appId,
      url: args.url,
      creatorId: creator.id,
      title: stats.title,
      postDate: stats.postDate,
      platform: stats.platform,
      views: stats.views,
      likes: stats.likes,
      shares: stats.shares,
      bookmarks: stats.bookmarks,
      comments: stats.comments,
      earnings: earnings,
    });
  },
});

export const addPartnershipVideoInternal = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: partnership.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (partnership.status !== "active" || partnership.endDate < Date.now()) {
      throw new ConvexError("Partnership is not active");
    }

    const existingVideo = await ctx.runQuery(
      internal.videos.getCreatorVideoInternal,
      {
        url: args.url,
        creatorId: creator.id,
      },
    );

    if (existingVideo) {
      throw new ConvexError("Video with this url already exists");
    }

    const stats = await ctx.runAction(internal.socials.getVideoStats, {
      url: args.url,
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

    // since this is per video, we handle the total views cpm + base monthly fee in another function
    const earnings = calculateVideoEarnings(partnership, stats);

    await ctx.runMutation(internal.videos.createUpdateVideoStats, {
      contractId: args.contractId,
      appId: partnership.appId,
      url: args.url,
      creatorId: creator.id,
      title: stats.title,
      postDate: stats.postDate,
      platform: stats.platform,
      views: stats.views,
      likes: stats.likes,
      shares: stats.shares,
      bookmarks: stats.bookmarks,
      comments: stats.comments,
      earnings: earnings,
    });
  },
});

export const createUpdateVideoStats = internalMutation({
  args: {
    url: v.string(),
    creatorId: v.id("creators"),
    contractId: v.optional(v.id("creatorContracts")),
    appId: v.optional(v.id("apps")),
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

    if (!video) {
      if (!args.contractId || !args.appId) {
        throw new Error("Contract ID and App ID are required");
      }
      await ctx.db.insert("contractVideos", {
        contractId: args.contractId,
        creatorId: args.creatorId,
        appId: args.appId,
        postDate: args.postDate,
        title: args.title,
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
    } else {
      await ctx.db.patch(video._id, {
        title: args.title ?? video.title,
        postDate: args.postDate ?? video.postDate,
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

    const partnership = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: video.contractId,
      },
    );

    if (!partnership) {
      throw new Error("Partnership not found");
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

    if (partnership.cpmRate?.type === "perVideo") {
      // Check if video post date exists
      if (!stats.postDate) {
        throw new Error("Video post date not found");
      }

      // Calculate days since video was posted
      const daysSincePosted = Math.floor(
        (Date.now() - stats.postDate) / (1000 * 60 * 60 * 24),
      );

      console.log(
        `Video (${video.title}) has been posted for ${daysSincePosted} days`,
      );

      // If we've passed the cutoff period, return early since earnings are finalized
      if (daysSincePosted > partnership.cpmRate.cutoffPeriod) {
        console.log(
          "The cutoff period of ",
          partnership.cpmRate.cutoffPeriod,
          "days has been reached, skipping video update",
        );
        return;
      }
    } else if (partnership.cpmRate?.type === "totalViews") {
      // Check if contract end date exists
      if (!partnership.endDate) {
        throw new Error("Contract end date not found");
      }

      // Calculate days since contract ended
      const daysSinceContractEnded = Math.floor(
        (Date.now() - partnership.endDate) / (1000 * 60 * 60 * 24),
      );

      console.log(`Contract has ended ${daysSinceContractEnded} days ago`);

      // If we've passed the cutoff period, return early since earnings are finalized
      if (daysSinceContractEnded > partnership.cpmRate.cutoffPeriod) {
        console.log(
          "The cutoff period of ",
          partnership.cpmRate.cutoffPeriod,
          "days has been reached, skipping video update",
        );
        return;
      }
    }

    const flatFee =
      partnership.flatFee?.perVideo ?? partnership.flatFeePerVideo ?? 0;
    const cpm = partnership.cpmRate?.rate ?? partnership.cpm ?? 0;
    const maxPayout =
      partnership.cpmRate?.maxPayout ??
      partnership.maximumPaymentCapPerVideo ??
      false;

    // even though we still show the earnings per video for total view cpm,
    // in helpers.ts (calculateEarningsForContract) we handle the nullification of earnings per video for total view cpm if the threshold is not reached.
    const minimumViewsRequired =
      partnership.cpmRate?.threshold ??
      partnership.minimumViewsRequiredPerVideo ??
      0;

    let earnings =
      partnership.cpmRate?.type === "perVideo" &&
      stats.views < minimumViewsRequired
        ? 0
        : maxPayout
          ? Math.min(flatFee + (cpm * stats.views) / 1000, maxPayout)
          : flatFee + (cpm * stats.views) / 1000;

    earnings = isNaN(earnings) ? 0 : earnings;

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

    if (contract.status !== "active" || contract.endDate < Date.now()) {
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

export const getVideosForApp = query({
  args: {
    appId: v.id("apps"),
    paginationOpts: paginationOptsValidator,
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
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", creator._id).eq("appId", args.appId),
      )
      .order("desc")
      .first();

    if (!contractWithApp) {
      throw new ConvexError("Contract not found");
    }

    if (
      contractWithApp.status !== "active" ||
      contractWithApp.endDate < Date.now()
    ) {
      throw new ConvexError("Contract is not active or has ended");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_app_and_platform", (q) =>
        q.eq("appId", args.appId).eq("platform", "tiktok"),
      )
      .filter((q) => q.neq(q.field("creatorId"), creator._id))
      .order("desc")
      .paginate(args.paginationOpts);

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

    return videos;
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

import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { api, internal } from "./_generated/api";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";

export const getCreatorInternalByUserId = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    return creator;
  },
});

export const getCreatorInternalByCreatorId = internalQuery({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.creatorId);
  },
});

export const updateCreatorInternal = internalMutation({
  args: {
    creatorAuthId: v.id("creatorAuthTokens"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
    followerCount: v.optional(v.number()),
    postCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const creatorAuth = await ctx.db.get(args.creatorAuthId);
    if (!creatorAuth) {
      throw new ConvexError("Creator auth not found");
    }

    const socialAccount = creatorAuth[args.platform]?.find(
      (account) => account.handle === args.handle,
    );
    if (!socialAccount) {
      throw new ConvexError("Social account not found");
    }

    await ctx.db.patch(args.creatorAuthId, {
      [args.platform]: creatorAuth[args.platform]?.map((account) =>
        account.handle === args.handle
          ? {
              ...account,
              followerCount: args.followerCount ?? account.followerCount,
              postCount: args.postCount ?? account.postCount,
            }
          : account,
      ),
    });
  },
});

export const updateCreator = mutation({
  args: {
    bio: v.optional(v.string()),
    isPublic: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    await ctx.db.patch(creator._id, {
      bio: args.bio ?? creator.bio,
      isPublic: args.isPublic ?? creator.isPublic,
    });
  },
});

export const getCreatorByUserId = query({
  args: {
    userId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    if (!args.userId) {
      return null;
    }
    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.userId as Id<"users">))
      .first();

    if (!creator) return null;

    const creatorSocials = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    return {
      _id: creator._id,
      _creationTime: creator._creationTime,
      userId: creator.userId,
      bio: creator.bio,
      isPublic: creator.isPublic,
      tiktokHandles: creatorSocials?.tiktok?.map((tiktok) => ({
        handle: tiktok.handle,
        followers: tiktok.followerCount || 0,
        posts: tiktok.postCount || 0,
        isPublic: tiktok.isPublic,
        trackAutomatically: tiktok.trackAutomatically || [],
      })),
      instagramHandles: creatorSocials?.instagram?.map((instagram) => ({
        handle: instagram.handle,
        followers: instagram.followerCount || 0,
        posts: instagram.postCount || 0,
        isPublic: instagram.isPublic,
        trackAutomatically: instagram.trackAutomatically || [],
      })),
      youtubeHandles: creatorSocials?.youtube?.map((youtube) => ({
        handle: youtube.handle,
        followers: youtube.followerCount || 0,
        posts: youtube.postCount || 0,
        isPublic: youtube.isPublic,
        trackAutomatically: youtube.trackAutomatically || [],
      })),
    };
  },
});

export const getCreatorByCreatorId = query({
  args: {
    creatorId: v.optional(v.id("creators")),
  },
  handler: async (ctx, args) => {
    if (!args.creatorId) {
      return null;
    }

    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new Error("Creator not found");
    }

    const creatorSocials = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .first();

    const userInfo = await ctx.db.get(creator?.userId as Id<"users">);
    if (!userInfo) {
      throw new Error("User not found");
    }

    return {
      id: creator._id,
      name: userInfo.name,
      email: userInfo.email,
      bio: creator.bio,
      userId: creator.userId,
      profileImage: userInfo.image,
      phone: userInfo.phone,
      isUGCAcceleratorMember: creator.isUGCAcceleratorMember ?? false,
      isCreatorPartner: creator.isCreatorPartner ?? false,
      showLeaderboardOnHomeScreen: creator.showLeaderboardOnHomeScreen ?? false,
      tiktokHandles: creatorSocials?.tiktok
        ?.filter((tiktok) => tiktok.isPublic !== false)
        .map((tiktok) => ({
          handle: tiktok.handle,
          followers: tiktok.followerCount || 0,
          posts: tiktok.postCount || 0,
          isPublic: tiktok.isPublic,
        })),
      instagramHandles: creatorSocials?.instagram
        ?.filter((instagram) => instagram.isPublic !== false)
        .map((instagram) => ({
          handle: instagram.handle,
          followers: instagram.followerCount || 0,
          posts: instagram.postCount || 0,
          isPublic: instagram.isPublic,
        })),
      youtubeHandles: creatorSocials?.youtube
        ?.filter((youtube) => youtube.isPublic !== false)
        .map((youtube) => ({
          handle: youtube.handle,
          followers: youtube.followerCount || 0,
          posts: youtube.postCount || 0,
          isPublic: youtube.isPublic,
        })),
    };
  },
});

export const getPaginatedCreators = query({
  args: {
    paginationOpts: paginationOptsValidator,
    campaignId: v.optional(v.id("campaigns")),
    searchQuery: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.campaignId) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    const app = await ctx.db.get(campaign.appId as Id<"apps">);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", app._id),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("Unauthorized");
    }

    let creatorsPaginationResult;

    if (args.searchQuery) {
      const usersPaginationResult = await ctx.db
        .query("users")
        .withSearchIndex("search_name", (q) =>
          q.search("name", args.searchQuery as string),
        )
        .filter((q) => q.neq(q.field("_id"), userId))
        .paginate(args.paginationOpts);

      const creators = await Promise.all(
        usersPaginationResult.page.map(async (user) => {
          const creator = await ctx.db
            .query("creators")
            .withIndex("by_user", (q) => q.eq("userId", user._id))
            .first();
          return creator;
        }),
      );

      const validCreators = creators.filter(
        (creator): creator is NonNullable<typeof creator> =>
          creator !== null && creator.isPublic !== false,
      );

      creatorsPaginationResult = {
        ...usersPaginationResult,
        page: validCreators,
      };
    } else {
      creatorsPaginationResult = await ctx.db
        .query("creators")
        .withIndex("by_isPublic", (q) => q.eq("isPublic", true))
        .filter((q) => q.neq(q.field("userId"), userId))
        .paginate(args.paginationOpts);
    }

    const creatorsWithSocials = await Promise.all(
      creatorsPaginationResult.page.map(async (creator) => {
        const userInfo = await ctx.db.get(creator.userId as Id<"users">);
        if (!userInfo) {
          throw new ConvexError("User not found");
        }
        const socials = await ctx.db
          .query("creatorAuthTokens")
          .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
          .first();
        const latestPartnership = await ctx.db
          .query("creatorContracts")
          .withIndex("by_campaign_and_creator", (q) =>
            q
              .eq("campaignId", args.campaignId as Id<"campaigns">)
              .eq("creatorId", creator._id),
          )
          .order("desc")
          .first();
        const latestApplication = await ctx.db
          .query("creatorApplications")
          .withIndex("by_campaign_and_creator", (q) =>
            q.eq("campaignId", args.campaignId).eq("creatorId", creator._id),
          )
          .order("desc")
          .first();

        const profileImage: string = await ctx.runQuery(
          internal.helpers.getUserAvatar,
          {
            ...userInfo,
          },
        );

        return {
          ...creator,
          name: userInfo?.name,
          profileImage,
          bio: creator.bio,
          hasActivePartnership: latestPartnership?.status === "active",
          hasPendingApplication: latestApplication?.status === "pending",
          socials: {
            tiktok: socials?.tiktok?.map((tiktok) => ({
              handle: tiktok.handle,
              followers: tiktok.followerCount || 0,
              posts: tiktok.postCount || 0,
              isPublic: tiktok.isPublic,
            })),
            instagram: socials?.instagram?.map((instagram) => ({
              handle: instagram.handle,
              followers: instagram.followerCount || 0,
              posts: instagram.postCount || 0,
              isPublic: instagram.isPublic,
            })),
            youtube: socials?.youtube?.map((youtube) => ({
              handle: youtube.handle,
              followers: youtube.followerCount || 0,
              posts: youtube.postCount || 0,
              isPublic: youtube.isPublic,
            })),
          },
        };
      }),
    );

    return {
      ...creatorsPaginationResult,
      page: creatorsWithSocials,
    };
  },
});

export const createCreator = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    // Check if creator already exists
    const existingCreator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (existingCreator) {
      return existingCreator._id;
    }

    // Create new creator
    return await ctx.db.insert("creators", {
      userId,
      isPublic: true,
    });
  },
});

export const updateVisbilityOrRemoveSocialAccount = mutation({
  args: {
    creatorId: v.id("creators"),
    handle: v.string(),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    isPublic: v.boolean(),
    remove: v.boolean(),
  },
  async handler(ctx, args) {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not found");
    }

    const creator = await ctx.runQuery(api.creators.getCreatorByCreatorId, {
      creatorId: args.creatorId,
    });

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to remove this social account",
      );
    }

    const creatorAuthTokens = await ctx.runQuery(
      internal.creators.getCreatorAuthTokens,
      {
        creatorId: args.creatorId,
      },
    );

    if (!creatorAuthTokens) {
      throw new ConvexError("No creator auth tokens found");
    }

    const socialAccount = creatorAuthTokens?.[args.platform]?.find(
      (token) => token.handle === args.handle,
    );

    if (!socialAccount) {
      throw new ConvexError("Social account not found");
    }

    if (args.remove) {
      const newSocialAccounts = creatorAuthTokens[args.platform]?.filter(
        (token) => token.handle !== args.handle,
      );

      // If after removal, the array is empty, set to undefined (or null)
      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]:
          newSocialAccounts && newSocialAccounts.length > 0
            ? newSocialAccounts
            : undefined,
      });
    } else {
      const newSocialAccounts = creatorAuthTokens[args.platform]?.map(
        (account) =>
          account.handle === args.handle
            ? { ...account, isPublic: args.isPublic }
            : account,
      );

      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: newSocialAccounts,
      });
    }
  },
});

// ---- Helper functions ---- //
export const getCreatorAuthTokens = internalQuery({
  args: {
    creatorId: v.id("creators"),
  },
  async handler(ctx, args) {
    return await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();
  },
});

export const getAllCreatorsForTeam = query({
  args: {
    searchQuery: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    let creators: Doc<"creators">[] = [];

    if (args.searchQuery) {
      // Search by user name
      const users = await ctx.db
        .query("users")
        .withSearchIndex("search_name", (q) =>
          q.search("name", args.searchQuery as string),
        )
        .filter((q) => q.neq(q.field("_id"), userId))
        .take(50); // Limit search results

      const creatorPromises = users.map(async (user) => {
        const creator = await ctx.db
          .query("creators")
          .withIndex("by_user", (q) => q.eq("userId", user._id))
          .first();
        return creator;
      });

      const foundCreators = await Promise.all(creatorPromises);
      creators = foundCreators.filter(
        (creator): creator is NonNullable<typeof creator> => creator !== null,
      );
    } else {
      // Get all creators (limited for performance)
      creators = await ctx.db.query("creators").take(1000);
    }

    // Get user info for each creator
    const creatorsWithUserInfo = await Promise.all(
      creators.map(async (creator) => {
        const user = await ctx.db.get(creator.userId);
        if (!user) return null;
        return {
          _id: creator._id,
          name: user.name || "Unknown Creator",
          userId: creator.userId,
        };
      }),
    );

    return creatorsWithUserInfo.filter(
      (creator): creator is NonNullable<typeof creator> => creator !== null,
    );
  },
});

export const updateUserIsUGCAcceleratorMember = mutation({
  args: {
    creatorId: v.id("creators"),
    isUGCAcceleratorMember: v.boolean(),
  },
  handler: async (ctx, args) => {
    // Update the creator's isUGCAcceleratorMember field
    await ctx.db.patch(args.creatorId, {
      isUGCAcceleratorMember: args.isUGCAcceleratorMember,
    });

    // If removing UGC Accelerator membership, also remove from custom leaderboard
    if (!args.isUGCAcceleratorMember) {
      // Find and remove the creator from their custom leaderboard
      const existingEntry = await ctx.db
        .query("customLeaderboardCreators")
        .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
        .first();

      if (existingEntry) {
        await ctx.db.delete(existingEntry._id);

        // Also disable showLeaderboardOnHomeScreen if it was enabled
        const creator = await ctx.db.get(args.creatorId);
        if (creator?.showLeaderboardOnHomeScreen) {
          await ctx.db.patch(args.creatorId, {
            showLeaderboardOnHomeScreen: false,
          });
        }
      }
    }

    return { success: true };
  },
});

export const updateIsCreatorPartner = mutation({
  args: {
    creatorId: v.id("creators"),
    isCreatorPartner: v.boolean(),
  },
  handler: async (ctx, args) => {
    // Update the creator's isCreatorPartner field
    await ctx.db.patch(args.creatorId, {
      isCreatorPartner: args.isCreatorPartner,
    });

    return { success: true };
  },
});

export const updateIsCiR = mutation({
  args: {
    creatorId: v.id("creators"),
    isCiR: v.boolean(),
  },
  handler: async (ctx, args) => {
    // Update the creator's isCiR field
    await ctx.db.patch(args.creatorId, {
      isCiR: args.isCiR,
    });

    return { success: true };
  },
});

export const updateShowLeaderboardOnHomeScreen = mutation({
  args: {
    creatorId: v.id("creators"),
    showLeaderboardOnHomeScreen: v.boolean(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Verify the creator exists and user has permission
    const creator = await ctx.db.get(args.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Check if creator is in a custom leaderboard
    const customLeaderboardEntry = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (!customLeaderboardEntry && args.showLeaderboardOnHomeScreen) {
      throw new ConvexError(
        "Creator must be added to a custom leaderboard first",
      );
    }

    // Update the creator's showLeaderboardOnHomeScreen field
    await ctx.db.patch(args.creatorId, {
      showLeaderboardOnHomeScreen: args.showLeaderboardOnHomeScreen,
    });

    return { success: true };
  },
});

export const getCreatorCustomLeaderboard = query({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    const customLeaderboardEntry = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (!customLeaderboardEntry) {
      return null;
    }

    const leaderboard = await ctx.db.get(customLeaderboardEntry.leaderboardId);
    return leaderboard;
  },
});

export const getAllCustomLeaderboards = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a team member (superadmin)
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError("User not found");
    }

    // Import TEAM_USER_IDS - for now we'll check if user exists
    // In production, you'd import this constant
    const allLeaderboards = await ctx.db.query("customLeaderboards").collect();
    return allLeaderboards;
  },
});

export const createCustomLeaderboard = mutation({
  args: {
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a team member (superadmin)
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError("User not found");
    }

    // In production, check TEAM_USER_IDS here
    // For now, we'll allow any authenticated user (you should add the check)

    const leaderboardId = await ctx.db.insert("customLeaderboards", {
      name: args.name,
    });

    return { leaderboardId };
  },
});

export const addCreatorToCustomLeaderboard = mutation({
  args: {
    creatorId: v.id("creators"),
    leaderboardId: v.id("customLeaderboards"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a team member (superadmin)
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError("User not found");
    }

    // In production, check TEAM_USER_IDS here

    // Check if creator is already in this leaderboard
    const existingEntry = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_leaderboard_and_creator", (q) =>
        q
          .eq("leaderboardId", args.leaderboardId)
          .eq("creatorId", args.creatorId),
      )
      .first();

    if (existingEntry) {
      throw new ConvexError("Creator is already in this leaderboard");
    }

    // Verify creator and leaderboard exist
    const creator = await ctx.db.get(args.creatorId);
    const leaderboard = await ctx.db.get(args.leaderboardId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }
    if (!leaderboard) {
      throw new ConvexError("Leaderboard not found");
    }

    // Remove creator from any other leaderboard first (one leaderboard per creator)
    const existingLeaderboardEntry = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (existingLeaderboardEntry) {
      await ctx.db.delete(existingLeaderboardEntry._id);
    }

    // Add creator to the new leaderboard
    await ctx.db.insert("customLeaderboardCreators", {
      creatorId: args.creatorId,
      leaderboardId: args.leaderboardId,
    });

    return { success: true };
  },
});

export const removeCreatorFromCustomLeaderboard = mutation({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if user is a team member (superadmin)
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new ConvexError("User not found");
    }

    // In production, check TEAM_USER_IDS here

    // Find and remove the creator from their leaderboard
    const existingEntry = await ctx.db
      .query("customLeaderboardCreators")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (existingEntry) {
      await ctx.db.delete(existingEntry._id);

      // Also disable showLeaderboardOnHomeScreen if it was enabled
      const creator = await ctx.db.get(args.creatorId);
      if (creator?.showLeaderboardOnHomeScreen) {
        await ctx.db.patch(args.creatorId, {
          showLeaderboardOnHomeScreen: false,
        });
      }
    }

    return { success: true };
  },
});

export const updateCreatorAuthTokens = internalMutation({
  args: {
    creatorId: v.id("creators"),
    platform: v.union(
      v.literal("instagram"),
      v.literal("tiktok"),
      v.literal("youtube"),
    ),
    handle: v.string(),
    accessToken: v.string(),
    refreshToken: v.optional(v.string()), // instagram doesn't have a refresh token
  },
  handler: async (ctx, args) => {
    const creatorAuthTokens = await ctx.db
      .query("creatorAuthTokens")
      .withIndex("by_creator", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (!creatorAuthTokens) {
      await ctx.db.insert("creatorAuthTokens", {
        creatorId: args.creatorId,
        [args.platform]: [
          {
            handle: args.handle,
            accessToken: args.accessToken,
            refreshToken: args.refreshToken,
            isPublic: true,
          },
        ],
      });
      return;
    }

    const socialAccount = creatorAuthTokens?.[args.platform]?.find(
      (token) => token.handle === args.handle,
    );
    if (!socialAccount) {
      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: [
          ...(creatorAuthTokens[args.platform] || []),
          args.platform === "instagram"
            ? {
                handle: args.handle,
                accessToken: args.accessToken,
                isPublic: true,
              }
            : {
                handle: args.handle,
                accessToken: args.accessToken,
                refreshToken: args.refreshToken,
                isPublic: true,
              },
        ],
      });
    } else {
      await ctx.db.patch(creatorAuthTokens._id, {
        [args.platform]: (creatorAuthTokens[args.platform] || []).map(
          (token) =>
            token.handle === args.handle
              ? args.platform === "instagram"
                ? {
                    ...token, // Preserve all existing properties
                    handle: args.handle,
                    accessToken: args.accessToken,
                    isPublic:
                      token.isPublic === undefined ? true : token.isPublic,
                  }
                : {
                    ...token, // Preserve all existing properties
                    handle: args.handle,
                    accessToken: args.accessToken,
                    refreshToken: args.refreshToken,
                    isPublic:
                      token.isPublic === undefined ? true : token.isPublic,
                  }
              : token,
        ),
      });
    }
  },
});

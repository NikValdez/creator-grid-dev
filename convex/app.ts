import { mutation, query } from "@cvx/_generated/server";

import { Doc } from "./_generated/dataModel";
import { User } from "~/types";
import { asyncMap } from "convex-helpers";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "@cvx/_generated/api";
import { v } from "convex/values";

export const getCurrentUser = query({
  args: {},
  handler: async (ctx): Promise<User | undefined> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    const [user, creator] = await Promise.all([
      ctx.db.get(userId),
      ctx.db
        .query("creators")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first(),
    ]);

    let creatorSocials: Partial<Doc<"creatorAuthTokens">> | undefined;
    let creatorPartnerships: (Doc<"creatorContracts"> & {
      campaign: Doc<"campaigns">;
      app: Doc<"apps">;
    })[] = [];

    if (creator) {
      const creatorAuthTokens = await ctx.db
        .query("creatorAuthTokens")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .first();

      if (creatorAuthTokens) {
        creatorSocials = {
          instagram: creatorAuthTokens.instagram,
          tiktok: creatorAuthTokens.tiktok,
          youtube: creatorAuthTokens.youtube,
        };
      }

      const partnerships = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .order("desc")
        .collect();

      const partnershipsWithCampaigns = await asyncMap(
        partnerships,
        async (partnership) => {
          const campaign = await ctx.db.get(partnership.campaignId);
          const app = await ctx.db.get(partnership.appId);
          if (!app || !campaign) {
            return null;
          }
          const logo = await ctx.runQuery(internal.helpers.getAppLogo, {
            ...app,
          });
          if (logo) {
            app.logo = logo;
          }
          return {
            ...partnership,
            campaign,
            app,
          };
        },
      );

      creatorPartnerships = partnershipsWithCampaigns.filter(
        (partnership): partnership is NonNullable<typeof partnership> =>
          partnership !== null,
      );
    }

    const appFounderList = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const appsList = await Promise.all(
      appFounderList.map(async (appFounder) => {
        const app = await ctx.db.get(appFounder.appId);
        if (!app) {
          return null;
        }
        const logo = await ctx.runQuery(internal.helpers.getAppLogo, {
          ...app,
        });
        return {
          ...app,
          logo,
        };
      }),
    );

    if (!user) {
      return;
    }

    const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
      ...user,
    });
    return {
      ...user,
      avatarUrl: avatarUrl || undefined,
      creator,
      creatorSocials,
      creatorPartnerships,
      appsList: appsList.filter(
        (app): app is NonNullable<typeof app> => app !== null,
      ),
    };
  },
});

export const updateName = mutation({
  args: {
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    await ctx.db.patch(userId, { name: args.name });
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("User not found");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

export const updateUserImage = mutation({
  args: {
    imageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    ctx.db.patch(userId, { image: args.imageId });
  },
});

export const removeUserImage = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    ctx.db.patch(userId, { image: undefined });
  },
});

export const deleteCurrentUserAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (creator) {
      // delete chat messages
      const chatMessages = await ctx.db
        .query("chatMessages")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .collect();

      await asyncMap(chatMessages, async (chatMessage) => {
        await ctx.db.delete(chatMessage._id);
      });

      const creatorAuthTokens = await ctx.db
        .query("creatorAuthTokens")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .first();

      if (creatorAuthTokens) {
        await ctx.db.delete(creatorAuthTokens._id);
      }

      await ctx.db.delete(creator._id);
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    if (appFounders.length > 0) {
      await asyncMap(appFounders, async (appFounder) => {
        // Check if this is the last founder for this app
        const otherFounders = await ctx.db
          .query("appFounders")
          .withIndex("by_app", (q) => q.eq("appId", appFounder.appId))
          .filter((q) => q.neq(q.field("userId"), userId))
          .collect();

        if (otherFounders.length === 0) {
          // This is the last founder, delete the app
          await ctx.db.delete(appFounder.appId);
        }

        await ctx.db.delete(appFounder._id);
      });
    }

    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    await asyncMap(notifications, async (notification) => {
      await ctx.db.delete(notification._id);
    });

    //TODO: delete stripeConnectAccount
    //TODO: delete creatorVideoCommets/Projects/Versions ??
    //TODO: delete creatorContracts ??

    await ctx.db.delete(userId);
    await asyncMap(
      ["resend-otp", "google", "password", "youtube", "instagram", "tiktok"],
      async (provider) => {
        const authAccount = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) =>
            q.eq("userId", userId).eq("provider", provider),
          )
          .unique();
        if (!authAccount) {
          return;
        }
        await ctx.db.delete(authAccount._id);
      },
    );
  },
});

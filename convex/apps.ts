import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export const createApp = mutation({
  args: {
    name: v.string(),
    logo: v.optional(v.string()),
    description: v.string(),
    website: v.optional(v.string()),
    iosAppStoreLink: v.optional(v.string()),
    androidAppStoreLink: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }

    // Create the app
    const appId = await ctx.db.insert("apps", {
      ...args,
      status: "inactive",
    });

    // Create the app founder relationship
    await ctx.db.insert("appFounders", {
      userId,
      appId,
      role: "admin",
    });

    return appId;
  },
});

export const updateApp = mutation({
  args: {
    appId: v.id("apps"),
    description: v.optional(v.string()),
    website: v.optional(v.string()),
    iosAppStoreLink: v.optional(v.string()),
    androidAppStoreLink: v.optional(v.string()),
    testflight: v.optional(v.string()),
    brief: v.optional(v.string()),
    budgetCpmMin: v.optional(v.number()),
    budgetCpmMax: v.optional(v.number()),
    budgetFlatFeeMin: v.optional(v.number()),
    budgetFlatFeeMax: v.optional(v.number()),
    status: v.optional(v.union(v.literal("active"), v.literal("inactive"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    // Check if the user is a founder of this app
    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new Error("Not authorized to update this app");
    }

    const existingApp = await ctx.db.get(args.appId);

    // Update the app
    await ctx.db.patch(args.appId, {
      description: args.description ?? existingApp?.description,
      website: args.website ?? existingApp?.website,
      iosAppStoreLink: args.iosAppStoreLink ?? existingApp?.iosAppStoreLink,
      androidAppStoreLink:
        args.androidAppStoreLink ?? existingApp?.androidAppStoreLink,
      testflight: args.testflight ?? existingApp?.testflight,
      creatorBrief: args.brief ?? existingApp?.creatorBrief,
      budgetCpmMin: args.budgetCpmMin ?? existingApp?.budgetCpmMin,
      budgetCpmMax: args.budgetCpmMax ?? existingApp?.budgetCpmMax,
      budgetFlatFeeMin: args.budgetFlatFeeMin ?? existingApp?.budgetFlatFeeMin,
      budgetFlatFeeMax: args.budgetFlatFeeMax ?? existingApp?.budgetFlatFeeMax,
      status: args.status ?? existingApp?.status,
    });
  },
});

export const getApp = query({
  args: {
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return null;
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const app = await ctx.db.get(args.appId);

    if (!app) {
      throw new ConvexError("App not found");
    }

    return app;
  },
});

export const inviteFounder = mutation({
  args: {
    appId: v.id("apps"),
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const invitor = await ctx.db.get(userId);
    if (!invitor) {
      throw new ConvexError("Invitor not found");
    }

    const app = await ctx.db.get(args.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    const userIsAppAdmin = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!userIsAppAdmin || userIsAppAdmin.role !== "admin") {
      throw new ConvexError("Not authorized to invite founders");
    }

    const existingAppFounderInvites = await ctx.db
      .query("appFounderInvites")
      .withIndex("by_invitee_email", (q) => q.eq("inviteeEmail", args.email))
      .first();

    if (
      existingAppFounderInvites &&
      (existingAppFounderInvites.status === "pending" ||
        existingAppFounderInvites.status === "approved")
    ) {
      throw new ConvexError("User already invited to this app");
    }

    const inviteId = await ctx.db.insert("appFounderInvites", {
      invitorId: userId,
      inviteeEmail: args.email,
      appId: args.appId,
      status: "pending",
    });

    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.founderEmail.sendTeamInviteEmail,
      {
        appName: app.name,
        inviteId,
        inviteeEmail: args.email,
        inviterName: invitor.name as string,
      },
    );
  },
});

export const acceptOrRejectAppFounderInvite = mutation({
  args: {
    inviteId: v.id("appFounderInvites"),
    status: v.union(v.literal("accepted"), v.literal("rejected")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }
    const userInfo = await ctx.db.get(userId);
    if (!userInfo) {
      throw new ConvexError("User not found");
    }

    const appFounderInvite = await ctx.db.get(args.inviteId);
    if (!appFounderInvite) {
      throw new ConvexError("Invite not found");
    }

    if (appFounderInvite.inviteeEmail !== userInfo.email) {
      throw new ConvexError("Not authorized to accept or reject this invite");
    }

    if (args.status === "accepted") {
      await ctx.db.patch(args.inviteId, {
        status: "approved",
      });

      const isAlreadyAppFounder = await ctx.db
        .query("appFounders")
        .withIndex("by_user_and_app", (q) =>
          q.eq("userId", userInfo._id).eq("appId", appFounderInvite.appId),
        )
        .first();

      if (isAlreadyAppFounder) {
        throw new ConvexError("User is already a founder of this app");
      }

      await ctx.db.insert("appFounders", {
        userId: userInfo._id,
        appId: appFounderInvite.appId,
        role: "admin",
      });
    } else {
      await ctx.db.patch(args.inviteId, {
        status: "rejected",
      });
    }
  },
});

export const getAppFounders = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const userIsAppAdmin = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!userIsAppAdmin) {
      throw new ConvexError("Not authorized to get app founders");
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const appFoundersInfo = await Promise.all(
      appFounders.map(async (founder) => {
        const user = await ctx.db.get(founder.userId);
        return {
          ...founder,
          userName: user?.name,
          userEmail: user?.email,
        };
      }),
    );

    return appFoundersInfo;
  },
});

export const getAppFounderInvites = query({
  args: {
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return null;
    }

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const userIsAppAdmin = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    if (!userIsAppAdmin) {
      throw new ConvexError("Not authorized to get app founder invites");
    }

    const invites = await ctx.db
      .query("appFounderInvites")
      .withIndex("by_app", (q) => q.eq("appId", args.appId as Id<"apps">))
      .collect();

    return invites;
  },
});

export const getAppFounderInvitesForUser = query({
  args: {},
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const userInfo = await ctx.db.get(userId);
    if (!userInfo) {
      throw new ConvexError("User not found");
    }

    const invites = await ctx.db
      .query("appFounderInvites")
      .withIndex("by_invitee_email", (q) =>
        q.eq("inviteeEmail", userInfo.email as string),
      )
      .collect();

    const invitesWithAppInfo = await Promise.all(
      invites.map(async (invite) => {
        const app = await ctx.db.get(invite.appId);
        const invitor = await ctx.db.get(invite.invitorId);
        return {
          ...invite,
          appName: app?.name,
          invitorName: invitor?.name,
          invitorEmail: invitor?.email,
        };
      }),
    );

    return invitesWithAppInfo;
  },
});

export const deleteTeamInvite = mutation({
  args: {
    inviteId: v.id("appFounderInvites"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }
    const invitation = await ctx.db.get(args.inviteId);
    if (!invitation) {
      throw new ConvexError("Invitation not found");
    }

    const userIsAppAdmin = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", invitation.appId),
      )
      .first();

    if (!userIsAppAdmin) {
      throw new ConvexError("Not authorized to delete this invitation");
    }

    await ctx.db.delete(args.inviteId);
  },
});

export const removeTeamMember = mutation({
  args: {
    appId: v.id("apps"),
    teamUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    const isAdmin = appFounders.some(
      (founder) =>
        founder.userId === userId &&
        founder.role === "admin" &&
        founder.userId !== args.teamUserId,
    );

    if (!isAdmin) {
      throw new ConvexError(
        "Not authorized to remove team members or you are trying to remove yourself",
      );
    }

    const appFoundersEntryToRemove = appFounders.find(
      (founder) => founder.userId === args.teamUserId,
    );

    if (!appFoundersEntryToRemove) {
      throw new ConvexError("Team member not found");
    }

    await ctx.db.delete(appFoundersEntryToRemove._id);
  },
});

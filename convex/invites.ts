import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { Id } from "./_generated/dataModel";
import { currencyValidator } from "./schema";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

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
      .withIndex("by_invitee_email_and_app", (q) =>
        q.eq("inviteeEmail", args.email).eq("appId", args.appId),
      )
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
  handler: async (ctx) => {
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

// Creator Invite Functions

export const inviteCreator = mutation({
  args: {
    campaignId: v.id("campaigns"),
    emails: v.array(v.string()),
    startDate: v.number(),
    endDate: v.number(),
    currency: currencyValidator,
    requiredVideos: v.object({
      count: v.number(),
      duration: v.number(), // in days
    }),
    flatFee: v.optional(
      v.object({
        perVideo: v.optional(v.number()),
        timePeriod: v.optional(
          v.object({
            amount: v.number(),
            days: v.number(), // number of days (for full flexibility if people want to pay out every 10 days or something)
          }),
        ),
      }),
    ),
    cpmRate: v.optional(
      v.union(
        v.object({
          type: v.literal("totalViews"),
          threshold: v.number(),
          rate: v.number(),
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(),
        }),
        v.object({
          type: v.literal("perVideo"),
          threshold: v.number(),
          rate: v.number(),
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(),
        }),
      ),
    ),
    customMessage: v.optional(v.string()),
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

    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign) {
      throw new ConvexError("Campaign not found");
    }

    if (campaign.status === "ended") {
      throw new ConvexError("Campaign has ended");
    }

    const app = await ctx.db.get(campaign.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    // Check if user is an app founder
    const userIsAppAdmin = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", app._id),
      )
      .first();

    if (!userIsAppAdmin || userIsAppAdmin.role !== "admin") {
      throw new ConvexError("Not authorized to invite creators");
    }

    for (const email of args.emails) {
      try {
        // Check if there's already a pending invite for this email and app
        const existingInvite = await ctx.db
          .query("creatorInvites")
          .withIndex("by_invitee_email_and_campaign", (q) =>
            q.eq("inviteeEmail", email).eq("campaignId", args.campaignId),
          )
          .first();

        if (existingInvite && existingInvite.status === "pending") {
          throw new ConvexError(
            `Creator ${email} already has a pending invite for this campaign`,
          );
        }

        // Check if creator is already a user and has existing relationship
        const existingUser = await ctx.db
          .query("users")
          .withIndex("email", (q) => q.eq("email", email))
          .first();

        if (existingUser) {
          const creator = await ctx.db
            .query("creators")
            .withIndex("by_user", (q) => q.eq("userId", existingUser._id))
            .first();

          if (creator) {
            // Check for existing contract
            const existingContract = await ctx.db
              .query("creatorContracts")
              .withIndex("by_campaign_and_creator", (q) =>
                q
                  .eq("campaignId", args.campaignId)
                  .eq("creatorId", creator._id),
              )
              .first();

            const existingApplication = await ctx.db
              .query("creatorApplications")
              .withIndex("by_campaign_and_creator", (q) =>
                q
                  .eq("campaignId", args.campaignId)
                  .eq("creatorId", creator._id),
              )
              .first();

            if (
              existingApplication &&
              existingApplication.status === "pending"
            ) {
              throw new ConvexError(
                `Creator ${email} already has an application for this campaign, please review it.`,
              );
            }

            if (
              existingContract &&
              (existingContract.status === "active" ||
                existingContract.status === "pendingApproval")
            ) {
              throw new ConvexError(
                `Creator ${email} already has an active partnership for this campaign`,
              );
            }
          }
        }

        const inviteId = await ctx.db.insert("creatorInvites", {
          invitorId: userId,
          inviteeEmail: email,
          campaignId: args.campaignId,
          appId: app._id,
          status: "pending",
          startDate: args.startDate,
          endDate: args.endDate,
          currency: args.currency,
          requiredVideos: args.requiredVideos,
          flatFee: args.flatFee,
          cpmRate: args.cpmRate,
          customMessage: args.customMessage,
        });

        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.founderEmail.sendCreatorInviteEmail,
          {
            appName: app.name,
            creatorEmail: email,
            founderName: invitor.name as string,
            customMessage: args.customMessage,
            appDescription: app.description,
            inviteId,
            contractTerms: {
              startDate: args.startDate,
              endDate: args.endDate,
              requiredVideos: args.requiredVideos,
              flatFee: args.flatFee,
              cpmRate: args.cpmRate,
              currency: args.currency,
            },
            // Add challenge campaign specific info
            isChallengeCampaign: campaign.type === "challenge",
            challengeCpmReward:
              campaign.type === "challenge"
                ? campaign.predefinedCpm
                : undefined,
            validationRequirements:
              campaign.type === "challenge"
                ? campaign.validationRequirements
                : undefined,
          },
        );
      } catch (error) {
        console.error(error);
        throw new ConvexError(`Error sending invite email to ${email}`);
      }
    }

    return true;
  },
});

export const acceptOrRejectCreatorInvite = mutation({
  args: {
    inviteId: v.id("creatorInvites"),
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

    const creatorInvite = await ctx.db.get(args.inviteId);
    if (!creatorInvite) {
      throw new ConvexError("Invite not found");
    }

    if (creatorInvite.inviteeEmail !== userInfo.email) {
      throw new ConvexError("Not authorized to accept or reject this invite");
    }

    if (creatorInvite.status !== "pending") {
      throw new ConvexError("Invite has already been responded to");
    }

    // Update the invite status
    await ctx.db.patch(args.inviteId, {
      status: args.status,
      respondedAt: Date.now(),
    });

    if (args.status === "accepted") {
      // Ensure user has a creator profile
      let creator = await ctx.db
        .query("creators")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();

      if (!creator) {
        const creatorId = await ctx.db.insert("creators", {
          userId,
          isPublic: true,
        });
        creator = await ctx.db.get(creatorId);
        if (!creator) {
          throw new ConvexError("Creator not found");
        }
      }

      const campaign = await ctx.db.get(creatorInvite.campaignId);
      if (!campaign) {
        throw new ConvexError("Campaign not found");
      }

      if (campaign.status === "ended") {
        throw new ConvexError("Campaign has ended");
      }

      // Create the creator contract
      await ctx.db.insert("creatorContracts", {
        creatorId: creator._id,
        campaignId: creatorInvite.campaignId,
        appId: campaign.appId,
        status: "active", // Automatically active since founder pre-approved
        startDate: creatorInvite.startDate,
        endDate: creatorInvite.endDate,
        currency: creatorInvite.currency,
        requiredVideos: creatorInvite.requiredVideos,
        flatFee: creatorInvite.flatFee,
        cpmRate: creatorInvite.cpmRate,
      });

      // Notify app founders
      const app = await ctx.db.get(campaign.appId);
      if (app) {
        const founders = await ctx.db
          .query("appFounders")
          .withIndex("by_app", (q) => q.eq("appId", campaign.appId))
          .collect();

        const founderEmails: string[] = [];
        for (const founder of founders) {
          const founderInfo = await ctx.db.get(founder.userId);
          if (founderInfo?.email) {
            founderEmails.push(founderInfo.email);
          }
        }

        if (founderEmails.length > 0) {
          await ctx.scheduler.runAfter(
            0,
            internal.email.templates.founderEmail.sendContractStatusUpdateEmail,
            {
              appName: app.name,
              creatorName: userInfo.name ?? creatorInvite.inviteeEmail,
              founderEmails,
              status: "approved",
              currency: creatorInvite.currency,
              startDate: creatorInvite.startDate,
              endDate: creatorInvite.endDate,
              requiredVideos: creatorInvite.requiredVideos || {
                count: 0,
                duration: 0,
              },
              flatFee: creatorInvite.flatFee,
              cpmRate: creatorInvite.cpmRate,
            },
          );
        }

        // Automatically create affiliate coupon if configured for this campaign
        await ctx.scheduler.runAfter(
          0,
          internal.stripeApp.autoCreateCreatorCouponOnJoin,
          {
            campaignId: creatorInvite.campaignId,
            creatorId: creator._id,
            creatorName: userInfo.name ?? creatorInvite.inviteeEmail,
          },
        );
      }
    } else {
      await ctx.db.patch(args.inviteId, {
        status: "rejected",
        respondedAt: Date.now(),
      });

      const campaign = await ctx.db.get(
        creatorInvite.campaignId as Id<"campaigns">,
      );
      if (!campaign) {
        throw new ConvexError("Campaign not found");
      }

      const app = await ctx.db.get(campaign.appId);
      if (app) {
        const founders = await ctx.db
          .query("appFounders")
          .withIndex("by_app", (q) => q.eq("appId", campaign.appId))
          .collect();

        const founderEmails: string[] = [];
        for (const founder of founders) {
          const founderInfo = await ctx.db.get(founder.userId);
          if (founderInfo?.email) {
            founderEmails.push(founderInfo.email);
          }
        }

        if (founderEmails.length > 0) {
          await ctx.scheduler.runAfter(
            0,
            internal.email.templates.founderEmail.sendContractStatusUpdateEmail,
            {
              appName: app.name,
              creatorName: userInfo.name ?? creatorInvite.inviteeEmail,
              founderEmails,
              status: "rejected",
              currency: creatorInvite.currency,
              startDate: creatorInvite.startDate,
              endDate: creatorInvite.endDate,
              requiredVideos: creatorInvite.requiredVideos || {
                count: 0,
                duration: 0,
              },
              flatFee: creatorInvite.flatFee,
              cpmRate: creatorInvite.cpmRate,
            },
          );
        }
      }
    }
  },
});

export const getCreatorInvites = query({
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
      throw new ConvexError("Not authorized to get creator invites");
    }

    const invites = await ctx.db
      .query("creatorInvites")
      .withIndex("by_app", (q) => q.eq("appId", args.appId as Id<"apps">))
      .collect();

    // For each invite, fetch the campaign name and attach it
    const invitesWithCampaignName = await Promise.all(
      invites.map(async (invite) => {
        const campaign = await ctx.db.get(invite.campaignId as Id<"campaigns">);
        return {
          ...invite,
          campaignName: campaign?.name,
        };
      }),
    );

    return invitesWithCampaignName;
  },
});

export const getCreatorInvitesForUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    const userInfo = await ctx.db.get(userId);
    if (!userInfo) {
      throw new ConvexError("User not found");
    }

    const invites = await ctx.db
      .query("creatorInvites")
      .withIndex("by_invitee_email", (q) =>
        q.eq("inviteeEmail", userInfo.email as string),
      )
      .collect();

    const invitesWithAppInfo = await Promise.all(
      invites.map(async (invite) => {
        const app = await ctx.db.get(invite.appId);
        const invitor = await ctx.db.get(invite.invitorId);
        const campaign = await ctx.db.get(invite.campaignId as Id<"campaigns">);
        return {
          ...invite,
          appName: app?.name,
          appDescription: app?.description,
          invitorName: invitor?.name,
          invitorEmail: invitor?.email,
          campaignName: campaign?.name,
        };
      }),
    );

    return invitesWithAppInfo;
  },
});

export const deleteCreatorInvite = mutation({
  args: {
    inviteId: v.id("creatorInvites"),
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

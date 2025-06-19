import { internalMutation, mutation, query } from "./_generated/server";

import { ConvexError } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { PaginationResult } from "convex/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

export const getPaginatedNotifications = query({
  args: {
    paginationOpts: paginationOptsValidator,
    creatorId: v.optional(v.id("creators")),
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      console.error("Not authenticated");
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    if (!args.creatorId && !args.appId) {
      console.error("Either creatorId or appId must be provided");
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    let notifications: PaginationResult<Doc<"notifications">> = {
      page: [],
      isDone: true,
      continueCursor: "",
    };

    if (args.creatorId) {
      notifications = await ctx.db
        .query("notifications")
        .withIndex("by_userId_and_creatorId", (q) =>
          q.eq("userId", userId).eq("creatorId", args.creatorId),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    } else {
      notifications = await ctx.db
        .query("notifications")
        .withIndex("by_userId_and_appId", (q) =>
          q.eq("userId", userId).eq("appId", args.appId),
        )
        .order("desc")
        .paginate(args.paginationOpts);
    }

    return notifications;
  },
});

export const setNotificationsAsRead = mutation({
  args: {
    notificationIds: v.array(v.id("notifications")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }

    for (const notificationId of args.notificationIds) {
      const notification = await ctx.db.get(notificationId);
      if (!notification) {
        throw new ConvexError("Notification not found");
      }
      if (notification.userId !== userId) {
        throw new ConvexError("Not authorized");
      }
      await ctx.db.patch(notificationId, {
        isRead: true,
      });
    }
  },
});

export const sendNotification = internalMutation({
  args: {
    userId: v.id("users"),
    message: v.string(),
    redirectTo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("notifications", {
      userId: args.userId,
      message: args.message,
      redirectTo: args.redirectTo,
      isRead: false,
    });
  },
});

export const sendInvoiceUploadNotification = internalMutation({
  args: {
    founderUserIds: v.array(v.id("users")),
    creatorName: v.string(),
    campaignName: v.string(),
    contractId: v.id("creatorContracts"),
    appId: v.id("apps"),
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    for (const founderId of args.founderUserIds) {
      await ctx.db.insert("notifications", {
        userId: founderId,
        message: `${args.creatorName} has uploaded their invoice for the ${args.campaignName} partnership and is ready for payment.`,
        isRead: false,
        redirectTo: `/partnerships/${args.contractId}`,
        appId: args.appId,
        campaignId: args.campaignId,
        creatorId: args.creatorId,
      });
    }
  },
});

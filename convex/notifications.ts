import { internalMutation, mutation, query } from "./_generated/server";

import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

export const getPaginatedNotifications = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Not authenticated");
    }
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .paginate(args.paginationOpts);

    const notificationsWithImages = await Promise.all(
      notifications.page.map(async (notification) => {
        if (notification.appId) {
          const app = await ctx.db.get(notification.appId);
          const user = await ctx.db.get(notification.userId);
          return {
            ...notification,
            image:
              app?.logo ??
              user?.image ??
              `https://api.dicebear.com/9.x/lorelei/svg?seed=${user?._id}`,
          };
        } else {
          const user = await ctx.db.get(notification.userId);
          return {
            ...notification,
            image:
              user?.image ??
              `https://api.dicebear.com/9.x/lorelei/svg?seed=${user?._id}`,
          };
        }
      }),
    );

    return {
      ...notifications,
      page: notificationsWithImages,
    };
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

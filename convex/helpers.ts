import { ConvexError, v } from "convex/values";

import { Id } from "./_generated/dataModel";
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

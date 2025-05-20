import { ConvexError, v } from "convex/values";

import { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

export const isAppCreatorOrAppFounder = query({
  args: {
    creatorId: v.optional(v.id("creators")),
    appId: v.optional(v.id("apps")),
  },
  handler: async (ctx, args) => {
    if (!args.creatorId && !args.appId) {
      return false;
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db.get(args.creatorId as Id<"creators">);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorPartnerships = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q
          .eq("creatorId", args.creatorId as Id<"creators">)
          .eq("status", "active"),
      )
      .collect();

    const creatorApplications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_creator", (q) =>
        q.eq("creatorId", args.creatorId as Id<"creators">),
      )
      .collect();

    const hasRelationshipWithApp =
      creatorPartnerships.some(
        (partnership) => partnership.appId === args.appId,
      ) ||
      creatorApplications.some(
        (application) => application.appId === args.appId,
      );

    const isCreator = userId === creator.userId && hasRelationshipWithApp;

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    return isCreator ? creator._id : isAppFounder ? isAppFounder.userId : false;
  },
});

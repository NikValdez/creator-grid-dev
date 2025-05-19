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
      .query("appCreators")
      .withIndex("by_creator", (q) =>
        q.eq("creatorId", args.creatorId as Id<"creators">),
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

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId as Id<"apps">))
      .collect();

    const isAppFounder = appFounders.some(
      (founder) => founder.userId === userId,
    );

    return isCreator
      ? creator._id
      : isAppFounder
        ? appFounders.find((founder) => founder.userId === userId)?.userId
        : false;
  },
});

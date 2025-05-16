import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { query } from "./_generated/server";
import { v } from "convex/values";

export const getPaginatedCreatorPartnerships = query({
  args: {
    paginationOpts: paginationOptsValidator,
    type: v.optional(
      v.union(v.literal("contracts"), v.literal("applications")),
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    // Query based on type
    if (!args.type || args.type === "contracts") {
      const contracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .order("desc")
        .paginate(args.paginationOpts);

      const contractsWithApps = await Promise.all(
        contracts.page.map(async (contract) => ({
          ...contract,
          type: "contract",
          app: await ctx.db.get(contract.appId),
        })),
      );

      return {
        page: contractsWithApps,
        isDone: contracts.isDone,
        continueCursor: contracts.continueCursor,
      };
    } else {
      const applications = await ctx.db
        .query("creatorApplications")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .order("desc")
        .paginate(args.paginationOpts);

      const applicationsWithApps = await Promise.all(
        applications.page.map(async (application) => ({
          ...application,
          type: "application",
          app: await ctx.db.get(application.appId),
        })),
      );

      return {
        page: applicationsWithApps,
        isDone: applications.isDone,
        continueCursor: applications.continueCursor,
      };
    }
  },
});

export const getPaginatedAppsAvailableForPartnerships = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const apps = await ctx.db
      .query("apps")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .paginate(args.paginationOpts);

    return apps;
  },
});

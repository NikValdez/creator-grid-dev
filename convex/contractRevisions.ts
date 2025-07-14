import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";

export const createContractRevision = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    newEndDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!args.newEndDate) {
      throw new Error("New end date is required");
    }
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new Error("Not authenticated");
    }

    const contract = await ctx.db.get(args.contractId);

    if (!contract) {
      throw new Error("Contract not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new Error("You are not a founder of this app");
    }

    if (contract.status === "pendingApproval") {
      throw new Error("Contract is already pending approval");
    }

    const now = Date.now();
    if (args.newEndDate && args.newEndDate < now) {
      throw new Error("New end date cannot be in the past");
    }
    if (args.newEndDate && args.newEndDate < contract.endDate) {
      throw new Error(
        "New end date cannot be before the current contract end date",
      );
    }

    const revision = await ctx.db.insert("creatorContractRevisions", {
      contractId: args.contractId,
      newEndDate: args.newEndDate,
      status: "pendingCreatorApproval",
    });

    return revision;
  },
});

export const approveRejectContractRevision = mutation({
  args: {
    revisionId: v.id("creatorContractRevisions"),
    status: v.union(v.literal("approved"), v.literal("rejected")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new Error("Not authenticated");
    }

    const revision = await ctx.db.get(args.revisionId);

    if (!revision) {
      throw new Error("Revision not found");
    }

    const contract = await ctx.db.get(revision.contractId);

    if (!contract) {
      throw new Error("Contract not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder && revision.status === "pendingAppFounderApproval") {
      throw new Error(
        "You are not a founder of this app and the revision is pending app founder approval",
      );
    }

    const creator = await ctx.db.get(contract.creatorId);

    if (
      creator?.userId !== userId &&
      revision.status === "pendingCreatorApproval"
    ) {
      throw new Error(
        "You are not the creator for this contract and the revision is pending creator approval",
      );
    }

    if (args.status === "approved") {
      await ctx.db.patch(contract._id, {
        status: "active",
        endDate: revision.newEndDate,
      });
    }

    await ctx.db.patch(revision._id, {
      status: args.status,
    });

    return revision;
  },
});

export const getContractRevisions = query({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new Error("Not authenticated");
    }

    const contract = await ctx.db.get(args.contractId);

    if (!contract) {
      throw new Error("Contract not found");
    }

    let isAppFounderOrCreator = false;

    const creator = await ctx.db.get(contract.creatorId);

    if (creator?.userId === userId) {
      isAppFounderOrCreator = true;
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (appFounder) {
      isAppFounderOrCreator = true;
    }

    if (!isAppFounderOrCreator) {
      throw new ConvexError("You are not authorized to view this contract");
    }

    return await ctx.db
      .query("creatorContractRevisions")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();
  },
});

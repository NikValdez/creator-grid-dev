import { api, internal } from "./_generated/api";
import { internalQuery, mutation, query } from "./_generated/server";

import { ConvexError } from "convex/values";
import { Id } from "./_generated/dataModel";
import { calculateVideoRequirements } from "./helpers";
import { currencyValidator } from "./schema";
import { getAuthUserId } from "@convex-dev/auth/server";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

export const getPaginatedCreatorPartnershipsForCreator = query({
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
        .filter((q) =>
          q.or(
            q.eq(q.field("status"), "pending"),
            q.eq(q.field("status"), "rejected"),
          ),
        )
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

export const getPaginatedCreatorPartnershipsAndApplicationsForApp = query({
  args: {
    paginationOpts: paginationOptsValidator,
    appId: v.optional(v.id("apps")),
    type: v.optional(
      v.union(v.literal("contracts"), v.literal("applications")),
    ),
  },
  handler: async (ctx, args) => {
    if (!args.appId) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("You are not authorized to access this app");
    }

    if (!args.type || args.type === "contracts") {
      const contracts = await ctx.db
        .query("creatorContracts")
        .withIndex("by_app", (q) => q.eq("appId", args.appId as Id<"apps">))
        .order("desc")
        .paginate(args.paginationOpts);

      const contractsWithCreators = await Promise.all(
        contracts.page.map(async (contract) => {
          const creator = await ctx.db.get(contract.creatorId);
          const user = creator ? await ctx.db.get(creator.userId) : null;

          return {
            ...contract,
            creator: {
              ...creator,
              name: user?.name,
            },
          };
        }),
      );

      return {
        ...contracts,
        page: contractsWithCreators,
      };
    } else {
      const applications = await ctx.db
        .query("creatorApplications")
        .withIndex("by_app", (q) => q.eq("appId", args.appId as Id<"apps">))
        .order("desc")
        .paginate(args.paginationOpts);

      const applicationsWithCreators = await Promise.all(
        applications.page.map(async (application) => {
          const creator = await ctx.db.get(application.creatorId);
          const user = creator ? await ctx.db.get(creator.userId) : null;
          return {
            ...application,
            creator: {
              ...creator,
              name: user?.name,
            },
          };
        }),
      );

      return {
        ...applications,
        page: applicationsWithCreators,
      };
    }
  },
});

export const getPaginatedAppsAvailableForPartnerships = query({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const founderApps = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const apps = await ctx.db
      .query("apps")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .paginate(args.paginationOpts);

    const appsThatUserIsNotFounderOf = apps.page.filter(
      (app) => !founderApps.some((founder) => founder.appId === app._id),
    );

    return {
      ...apps,
      page: appsThatUserIsNotFounderOf,
    };
  },
});

export const getCreatorPartnershipsAndApplicationsWithApp = query({
  args: {
    creatorId: v.id("creators"),
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const creator = await ctx.db.get(args.creatorId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", args.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "You are not authorized to access this information",
      );
    }

    const creatorPartnerships = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", args.creatorId).eq("appId", args.appId),
      )
      .order("desc")
      .collect();

    const creatorApplications = await ctx.db
      .query("creatorApplications")
      .withIndex("by_creator_and_app", (q) =>
        q.eq("creatorId", args.creatorId).eq("appId", args.appId),
      )
      .order("desc")
      .collect();

    return {
      creatorPartnerships,
      creatorApplications,
    };
  },
});

export const createUpdatePartnership = mutation({
  args: {
    creatorApplicationId: v.optional(v.id("creatorApplications")),
    partnershipId: v.optional(v.id("creatorContracts")),
    creatorId: v.optional(v.id("creators")),
    appId: v.optional(v.id("apps")),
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
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    if (args.creatorApplicationId) {
      // case: approve creator application
      const creatorApplication = await ctx.db.get(args.creatorApplicationId);

      if (!creatorApplication) {
        throw new ConvexError("Creator application not found");
      }

      const isAppFounder = await ctx.db
        .query("appFounders")
        .withIndex("by_user_and_app", (q) =>
          q.eq("userId", userId).eq("appId", creatorApplication.appId),
        )
        .first();

      if (!isAppFounder) {
        throw new ConvexError(
          "You are not authorized to access this information",
        );
      }

      // Creating new partnership
      const latestCreatorContract = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator_and_app", (q) =>
          q
            .eq("creatorId", creatorApplication.creatorId)
            .eq("appId", creatorApplication.appId),
        )
        .order("desc")
        .first();

      if (
        latestCreatorContract &&
        (latestCreatorContract.status === "active" ||
          latestCreatorContract.status === "pendingApproval")
      ) {
        throw new ConvexError(
          "A contract already exists for this creator and app",
        );
      }

      const creator = await ctx.db.get(creatorApplication.creatorId);
      if (!creator) {
        throw new ConvexError("Creator not found");
      }
      const creatorInfo = await ctx.db.get(creator.userId);
      if (!creatorInfo) {
        throw new ConvexError("Creator info not found");
      }
      const app = await ctx.db.get(creatorApplication.appId);
      if (!app) {
        throw new ConvexError("App not found");
      }

      const newPartnershipId = await ctx.db.insert("creatorContracts", {
        creatorId: creatorApplication.creatorId,
        appId: creatorApplication.appId,
        status: "pendingApproval",
        startDate: args.startDate,
        endDate: args.endDate,
        currency: args.currency,
        requiredVideos: args.requiredVideos,
        flatFee: args.flatFee,
        cpmRate: args.cpmRate,
      });

      await ctx.db.patch(creatorApplication._id, {
        status: "approved",
        respondedAt: Date.now(),
      });

      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `Your application to partner with ${app.name} has been approved`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${newPartnershipId}`,
        isRead: false,
        creatorId: creatorApplication.creatorId,
      });

      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.creatorEmail.sendApplicationApprovedEmail,
        {
          appName: app.name,
          email: creatorInfo.email as string,
        },
      );
    } else {
      // If updating existing partnership (case: update pending partnership terms based on creator feedback/negotiation)
      if (args.partnershipId) {
        const existingPartnership = await ctx.db.get(args.partnershipId);

        if (!existingPartnership) {
          throw new ConvexError("Partnership not found");
        }

        if (existingPartnership.status !== "pendingApproval") {
          throw new ConvexError(
            "Can only update partnerships that are pending approval",
          );
        }

        const isAppFounder = await ctx.db
          .query("appFounders")
          .withIndex("by_user_and_app", (q) =>
            q.eq("userId", userId).eq("appId", existingPartnership.appId),
          )
          .first();

        if (!isAppFounder) {
          throw new ConvexError(
            "You are not authorized to update this partnership",
          );
        }

        await ctx.db.patch(args.partnershipId, {
          startDate: args.startDate,
          endDate: args.endDate,
          currency: args.currency,
          requiredVideos: args.requiredVideos,
          flatFee: args.flatFee,
          cpmRate: args.cpmRate,
        });

        return;
      } else {
        // create new partnership (case: create invite creator manually)
        // TODO: add potential custom message
        if (!args.creatorId || !args.appId) {
          throw new ConvexError("Creator ID and app ID are required");
        }

        const creator = await ctx.db.get(args.creatorId);

        if (!creator) {
          throw new ConvexError("Creator not found");
        }

        const userInfo = await ctx.db.get(creator.userId);
        if (!userInfo) {
          throw new ConvexError("User info not found");
        }

        const isAppFounder = await ctx.db
          .query("appFounders")
          .withIndex("by_user_and_app", (q) =>
            q.eq("userId", userId).eq("appId", args.appId as Id<"apps">),
          )
          .first();

        if (!isAppFounder) {
          throw new ConvexError(
            "You are not authorized to create a partnership",
          );
        }

        const founderInfo = await ctx.db.get(isAppFounder?.userId);
        if (!founderInfo) {
          throw new ConvexError("Founder info not found");
        }

        // check if creator already has an active partnership for this app
        const existingPartnership = await ctx.db
          .query("creatorContracts")
          .withIndex("by_creator_and_app", (q) =>
            q
              .eq("creatorId", args.creatorId as Id<"creators">)
              .eq("appId", args.appId as Id<"apps">),
          )
          .first();

        if (existingPartnership?.status === "active") {
          throw new ConvexError(
            "Creator already has an active partnership for this app",
          );
        }

        const existingApplication = await ctx.db
          .query("creatorApplications")
          .withIndex("by_creator_and_app", (q) =>
            q
              .eq("creatorId", args.creatorId as Id<"creators">)
              .eq("appId", args.appId as Id<"apps">),
          )
          .first();

        if (existingApplication?.status === "pending") {
          throw new ConvexError(
            "Creator already has a pending application for this app",
          );
        }

        const app = await ctx.db.get(args.appId);
        if (!app) {
          throw new ConvexError("App not found");
        }

        await ctx.db.insert("creatorContracts", {
          creatorId: args.creatorId,
          appId: args.appId,
          status: "pendingApproval",
          startDate: args.startDate,
          endDate: args.endDate,
          currency: args.currency,
          requiredVideos: args.requiredVideos,
          flatFee: args.flatFee,
          cpmRate: args.cpmRate,
        });

        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.founderEmail.sendCreatorInviteEmail,
          {
            creatorEmail: userInfo.email as string,
            founderName: founderInfo.name as string,
            appName: app.name,
            appDescription: app.description,
            contractTerms: {
              startDate: args.startDate,
              endDate: args.endDate,
              requiredVideos: args.requiredVideos,
              flatFee: args.flatFee,
              cpmRate: args.cpmRate,
              currency: args.currency,
            },
          },
        );
      }
    }
  },
});

export const approvePartnership = mutation({
  args: {
    partnershipId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const userInfo = await ctx.db.get(userId);
    if (!userInfo) {
      throw new ConvexError("User info not found");
    }

    const partnership = await ctx.db.get(args.partnershipId);

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const creator = await ctx.db.get(partnership.creatorId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    if (partnership.status !== "pendingApproval") {
      throw new ConvexError("Partnership is not pending approval");
    }

    if (userId !== creator.userId) {
      throw new ConvexError(
        "You are not authorized to approve this partnership",
      );
    }

    const founders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", partnership.appId))
      .collect();
    const founderEmails: string[] = [];
    for (const founder of founders) {
      const founderInfo = await ctx.db.get(founder.userId);
      if (founderInfo) {
        if (founderInfo.email) {
          founderEmails.push(founderInfo.email as string);
        }
      }
    }

    const app = await ctx.db.get(partnership.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    await ctx.db.patch(args.partnershipId, {
      status: "active",
    });

    const creatorInfo = await ctx.db.get(creator.userId);
    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
    }

    for (const founder of founders) {
      await ctx.db.insert("notifications", {
        userId: founder.userId,
        message: `${creatorInfo.name} has accepted the partnership terms`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${args.partnershipId}`,
        isRead: false,
        appId: partnership.appId,
      });
    }

    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.founderEmail.sendContractStatusUpdateEmail,
      {
        appName: app.name,
        creatorName: userInfo.name as string,
        startDate: partnership.startDate,
        endDate: partnership.endDate,
        requiredVideos: partnership.requiredVideos || {
          count: 0,
          duration: 0,
        },
        flatFee: partnership.flatFee,
        cpmRate: partnership.cpmRate,
        currency: partnership.currency,
        status: "approved",
        founderEmails,
      },
    );
  },
});

export const getPartnership = query({
  args: {
    partnershipId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const partnership = await ctx.db.get(args.partnershipId);

    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    const creator = await ctx.db.get(partnership.creatorId);
    const app = await ctx.db.get(partnership.appId);

    if (!creator) {
      throw new ConvexError("Creator not found");
    }
    const creatorInfo = await ctx.db.get(creator.userId);

    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", partnership.appId))
      .collect();

    if (!appFounders.length) {
      throw new ConvexError("App founders not found");
    }

    let isCreator = false;
    let isAppFounder = false;

    if (creator.userId === userId) {
      isCreator = true;
    }

    if (appFounders.some((appFounder) => appFounder.userId === userId)) {
      isAppFounder = true;
    }

    const founder = await ctx.db.get(
      appFounders.find((appFounder) => appFounder.role === "admin")
        ?.userId as Id<"users">,
    );

    if (!isCreator && !isAppFounder) {
      throw new ConvexError(
        "You are not authorized to access this information",
      );
    }

    if (partnership.documents) {
      const documents = await Promise.all(
        partnership.documents.map(async (document) => {
          if (document.url?.includes("https://")) {
            return { ...document, url: document.url };
          }
          const url = await ctx.storage.getUrl(document.url as Id<"_storage">);
          if (url) {
            return { ...document, url: url };
          }
          return document;
        }),
      );

      partnership.documents = documents;
    }

    return {
      partnership,
      creator: {
        creatorId: creator._id,
        ...creator,
        ...creatorInfo,
      },
      app,
      founder,
    };
  },
});

export const addDocumentToPartnership = mutation({
  args: {
    partnershipId: v.id("creatorContracts"),
    name: v.string(),
    url: v.union(v.string(), v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const partnership = await ctx.db.get(args.partnershipId);
    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    // Check if user is authorized (app founder)
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", partnership.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "You are not authorized to modify this partnership",
      );
    }

    // Add the document to the partnership
    const existingDocs = partnership.documents || [];
    const newDoc = {
      name: args.name,
      url: args.url,
      uploadedDate: Date.now(),
    };

    await ctx.db.patch(args.partnershipId, {
      documents: [...existingDocs, newDoc],
    });

    const creator = await ctx.db.get(partnership.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorInfo = await ctx.db.get(creator.userId);
    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", partnership.appId))
      .collect();

    // if the creator is not the one adding the document, that means a founder did it and we should send a notification to the creator
    if (creator.userId !== userId) {
      const app = await ctx.db.get(partnership.appId);
      if (!app) {
        throw new ConvexError("App not found");
      }
      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `A new document has been added to the partnership with ${app.name}`,
        redirectTo: `${process.env.SITE_URL}/partnerships/${args.partnershipId}`,
        isRead: false,
        creatorId: creator._id,
      });
    } else {
      // if the creator is the one adding the document, we should send a notification to the founders
      for (const founder of appFounders) {
        await ctx.db.insert("notifications", {
          userId: founder.userId,
          message: `${creatorInfo.name} has added a new document to their partnership`,
          redirectTo: `${process.env.SITE_URL}/partnerships/${args.partnershipId}`,
          isRead: false,
          appId: partnership.appId,
        });
      }
    }

    return newDoc;
  },
});

export const removeDocumentFromPartnership = mutation({
  args: {
    partnershipId: v.id("creatorContracts"),
    documentName: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const partnership = await ctx.db.get(args.partnershipId);
    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    // Check if user is authorized (app founder)
    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", partnership.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError(
        "You are not authorized to modify this partnership",
      );
    }
    // Remove the document from the partnership
    const existingDocs = partnership.documents || [];
    const docToRemove = existingDocs.find(
      (doc) => doc.name === args.documentName,
    );
    const updatedDocs = existingDocs.filter(
      (doc) => doc.name !== args.documentName,
    );

    // Delete the file from storage if it exists and is a storage ID
    if (docToRemove?.url && !docToRemove.url.includes("https://")) {
      await ctx.storage.delete(docToRemove.url as Id<"_storage">);
    }

    await ctx.db.patch(args.partnershipId, {
      documents: updatedDocs.length > 0 ? updatedDocs : undefined,
    });
  },
});

export const getPartnershipInternal = internalQuery({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.contractId);
  },
});

export const getPartnershipHistoricalPerformance = query({
  args: {
    contractId: v.id("creatorContracts"),
    accountType: v.union(v.literal("founder"), v.literal("creator")),
  },
  handler: async (ctx, args) => {
    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    const isAppFounderOrAppCreator = await ctx.runQuery(
      api.helpers.isAppFounderOrAppCreator,
      {
        accountType: args.accountType,
        appId: contract.appId,
      },
    );

    if (!isAppFounderOrAppCreator) {
      throw new ConvexError("Unauthorized");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract_and_creator_and_app", (q) =>
        q
          .eq("contractId", contract._id)
          .eq("creatorId", contract.creatorId)
          .eq("appId", contract.appId),
      )
      .collect();

    const videoRequirements = calculateVideoRequirements(contract, videos);

    return {
      videos,
      contract,
      totalRequiredVideos: videoRequirements?.totalRequired ?? null,
      postsLeft: videoRequirements?.postsLeft ?? null,
    };
  },
});

export const terminatePartnership = mutation({
  args: {
    partnershipId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const partnership = await ctx.db.get(args.partnershipId);
    if (!partnership) {
      throw new ConvexError("Partnership not found");
    }

    if (partnership.status !== "active") {
      throw new ConvexError("Partnership is not active");
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", partnership.appId),
      )
      .first();

    if (!isAppFounder || isAppFounder.role !== "admin") {
      throw new ConvexError(
        "You are not authorized to terminate this partnership",
      );
    }

    const creator = await ctx.db.get(partnership.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const creatorInfo = await ctx.db.get(creator.userId);
    if (!creatorInfo) {
      throw new ConvexError("Creator info not found");
    }

    const app = await ctx.db.get(partnership.appId);
    if (!app) {
      throw new ConvexError("App not found");
    }

    await ctx.db.patch(args.partnershipId, {
      status: "terminated",
    });

    await ctx.db.insert("notifications", {
      userId: creator.userId,
      message: `Your partnership with ${app.name} has been terminated`,
      redirectTo: `${process.env.SITE_URL}/partnerships/${args.partnershipId}`,
      isRead: false,
      creatorId: creator._id,
    });

    // Send email notification to creator
    await ctx.scheduler.runAfter(
      0,
      internal.email.templates.creatorEmail.sendPartnershipTerminationEmail,
      {
        email: creatorInfo.email as string,
        appName: app.name,
      },
    );
  },
});

export const getPartnershipsForCreator = query({
  args: {},
  handler: async (ctx, _) => {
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

    const partnerships = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", "active"),
      )
      .order("desc")
      .collect();

    const partnershipsWithApps = await Promise.all(
      partnerships.map(async (partnership) => {
        const app = await ctx.db.get(partnership.appId);
        return { ...partnership, app };
      }),
    );

    return partnershipsWithApps;
  },
});

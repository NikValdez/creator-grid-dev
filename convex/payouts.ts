import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { calculateEarningsForContract, isValidStorageId } from "./helpers";
import { internalMutation, mutation, query } from "./_generated/server";

import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

// Type for decrypted bank details
type BankDetails = {
  firstName: string;
  lastName: string;
  homeAddress: string;
  iban?: string;
  accountNumber: string;
  bicOrSwift: string;
} | null;

// Type for contract with additional data
type ContractWithDetails = Doc<"creatorContracts"> & {
  creatorInvoice?: string;
  paymentReceipt?: string;
  founderPaymentReceipt?: string;
  campaign: Doc<"campaigns">;
  creator: Doc<"creators"> & {
    name?: string;
    stripeConnectAccountId: string | null;
    bankDetails: BankDetails;
    hasManualPaymentMethod: boolean;
  };
  earnings: {
    earningsFlatFee: number;
    earningsPerVideoBonus: number;
    earningsCPM: number;
  };
};

export const getEndedContracts = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args): Promise<(ContractWithDetails | null)[]> => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new Error("User not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new Error("App founder not found");
    }
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .filter((q) =>
        q.or(
          q.eq(q.field("status"), "completed"),
          q.eq(q.field("status"), "terminated"),
        ),
      )
      .order("desc")
      .collect();

    // Create maps to store already fetched data
    const campaignMap = new Map<Id<"campaigns">, Doc<"campaigns">>();
    const creatorMap = new Map<Id<"creators">, Doc<"creators">>();
    const userMap = new Map<Id<"users">, Doc<"users">>();
    const stripeConnectAccountMap = new Map<
      Id<"creators">,
      Doc<"stripeConnectAccounts"> | null
    >();

    const contractsWithMoreData: (ContractWithDetails | null)[] =
      await Promise.all(
        contracts.map(async (contract): Promise<ContractWithDetails | null> => {
          const videos = await ctx.db
            .query("contractVideos")
            .withIndex("by_contract", (q) => q.eq("contractId", contract._id))
            .collect();

          // Filter out rejected videos for earnings calculations
          const validVideos = videos.filter(
            (video) => video.status === "approved" || !video.status,
          );
          const earnings = calculateEarningsForContract(contract, validVideos);
          let campaign;
          if (campaignMap.has(contract.campaignId)) {
            campaign = campaignMap.get(contract.campaignId);
          } else {
            campaign = await ctx.db.get(contract.campaignId);
            if (campaign) {
              campaignMap.set(contract.campaignId, campaign);
            }
          }

          const paymentReceipt = contract.paymentReceipt
            ? contract.paymentReceipt.includes("https://")
              ? contract.paymentReceipt
              : isValidStorageId(contract.paymentReceipt)
                ? ((await ctx.storage.getUrl(
                    contract.paymentReceipt as Id<"_storage">,
                  )) ?? undefined)
                : undefined
            : undefined;

          const founderPaymentReceipt = contract.founderPaymentReceipt
            ? contract.founderPaymentReceipt.includes("https://")
              ? contract.founderPaymentReceipt
              : isValidStorageId(contract.founderPaymentReceipt)
                ? ((await ctx.storage.getUrl(
                    contract.founderPaymentReceipt as Id<"_storage">,
                  )) ?? undefined)
                : undefined
            : undefined;

          const creatorInvoice = contract.creatorInvoice
            ? contract.creatorInvoice.includes("https://")
              ? contract.creatorInvoice
              : isValidStorageId(contract.creatorInvoice)
                ? ((await ctx.storage.getUrl(
                    contract.creatorInvoice as Id<"_storage">,
                  )) ?? undefined)
                : undefined
            : undefined;

          let creator;
          let userInfo;
          let stripeConnectAccount;
          let bankDetails = null;

          if (creatorMap.has(contract.creatorId)) {
            creator = creatorMap.get(contract.creatorId);
            if (creator) {
              userInfo = userMap.get(creator.userId);
            }
            stripeConnectAccount = stripeConnectAccountMap.get(
              contract.creatorId,
            );
          } else {
            creator = await ctx.db.get(contract.creatorId);
            if (creator) {
              creatorMap.set(contract.creatorId, creator);
              userInfo = await ctx.db.get(creator.userId);
              if (userInfo) {
                userMap.set(creator.userId, userInfo);

                // Get bank details if user has them (for manual payment)
                if (userInfo.bankDetails) {
                  bankDetails = await ctx.runQuery(
                    internal.app.getUserBankDetailsInternal,
                    { userId: userInfo._id },
                  );
                }
              }

              // Fetch stripe connect account for this creator
              stripeConnectAccount = await ctx.db
                .query("stripeConnectAccounts")
                .withIndex("byCreatorId", (q) =>
                  q.eq("creatorId", contract.creatorId),
                )
                .first();
              stripeConnectAccountMap.set(
                contract.creatorId,
                stripeConnectAccount,
              );
            }
          }

          if (campaign && creator) {
            return {
              ...contract,
              creatorInvoice,
              paymentReceipt,
              founderPaymentReceipt,
              campaign,
              creator: {
                ...creator,
                name: userInfo?.name,
                stripeConnectAccountId: stripeConnectAccount?.accountId || null,
                bankDetails: bankDetails, // Include bank details for manual payment
                hasManualPaymentMethod:
                  !!bankDetails && !stripeConnectAccount?.accountId, // Flag for manual payment
              },
              earnings,
            };
          }
          return null;
        }),
      );

    return contractsWithMoreData.filter(
      (contract): contract is ContractWithDetails => contract !== null,
    );
  },
});

export const getVideosNeedingPayment = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    const user = await getAuthUserId(ctx);

    if (!user) {
      throw new Error("User not found");
    }

    const appFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", user).eq("appId", args.appId),
      )
      .first();

    if (!appFounder) {
      throw new Error("App founder not found");
    }

    // Get all videos for this app
    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();

    // Create maps to store already fetched data
    const contractMap = new Map();
    const campaignMap = new Map();
    const creatorMap = new Map();
    const userMap = new Map();

    const videosWithMoreData = await Promise.all(
      videos.map(async (video) => {
        // Only process videos that are approved and have earnings > 0
        if (
          video.status !== "approved" ||
          !video.earnings ||
          video.earnings <= 0
        ) {
          return null;
        }

        // Skip videos that have already been paid
        if (video.paidAmount) {
          return null;
        }

        // Get contract info
        let contract: Doc<"creatorContracts"> | null = null;
        if (contractMap.has(video.contractId)) {
          contract = contractMap.get(video.contractId);
        } else {
          contract = await ctx.db.get(video.contractId);
          if (contract) {
            contractMap.set(video.contractId, contract);
          }
        }

        if (!contract) return null;

        // Get campaign info
        let campaign: Doc<"campaigns"> | null = null;
        if (campaignMap.has(contract.campaignId)) {
          campaign = campaignMap.get(contract.campaignId);
        } else {
          campaign = await ctx.db.get(contract.campaignId);
          if (campaign) {
            campaignMap.set(contract.campaignId, campaign);
          }
        }

        // Only include videos from challenge campaigns
        if (!campaign || campaign.type !== "challenge") {
          return null;
        }

        // We'll include videos regardless of cutoff period so we can show their status
        // The frontend will handle showing the appropriate status and disabling actions

        // Get creator info
        let creator: Doc<"creators"> | null = null;
        let userInfo: Doc<"users"> | null = null;
        if (creatorMap.has(contract.creatorId)) {
          creator = creatorMap.get(contract.creatorId);
          userInfo = userMap.get(creator?.userId);
        } else {
          creator = await ctx.db.get(contract.creatorId);
          if (creator) {
            creatorMap.set(contract.creatorId, creator);
            userInfo = await ctx.db.get(creator.userId);
            if (userInfo) {
              userMap.set(creator.userId, userInfo);
            }
          }
        }

        // Get video receipt URL if it exists
        const paymentReceipt = video.paymentReceipt
          ? video.paymentReceipt.includes("https://")
            ? video.paymentReceipt
            : isValidStorageId(video.paymentReceipt)
              ? ((await ctx.storage.getUrl(
                  video.paymentReceipt as Id<"_storage">,
                )) ?? undefined)
              : undefined
          : undefined;

        const creatorInvoice = video.creatorInvoice
          ? video.creatorInvoice.includes("https://")
            ? video.creatorInvoice
            : isValidStorageId(video.creatorInvoice)
              ? ((await ctx.storage.getUrl(
                  video.creatorInvoice as Id<"_storage">,
                )) ?? undefined)
              : undefined
          : undefined;

        return {
          ...video,
          contract,
          campaign,
          creator: {
            ...creator,
            name: userInfo?.name,
          },
          creatorInvoice,
          paymentReceipt,
        };
      }),
    );

    return videosWithMoreData.filter(Boolean);
  },
});

export const uploadCreatorInvoice = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    invoice: v.union(v.string(), v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not found");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Check if user is the creator of this contract
    const creator = await ctx.db.get(contract.creatorId);
    if (!creator || creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to upload invoice for this contract",
      );
    }

    // Check if contract is completed or terminated
    if (contract.status !== "completed" && contract.status !== "terminated") {
      throw new ConvexError(
        "Contract must be completed or terminated to upload invoice",
      );
    }

    // Check if invoice is already uploaded
    if (contract.creatorInvoice) {
      throw new ConvexError(
        "Invoice has already been uploaded for this contract",
      );
    }

    // Calculate earnings to check if payment is needed
    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();

    // Filter out rejected videos for earnings calculations
    const validVideos = videos.filter(
      (video) => video.status === "approved" || !video.status,
    );
    const earnings = calculateEarningsForContract(contract, validVideos);
    const totalEarnings =
      earnings.earningsFlatFee +
      earnings.earningsPerVideoBonus +
      earnings.earningsCPM;

    if (totalEarnings <= 0) {
      throw new ConvexError(
        "No payment is due for this contract - invoice upload not required",
      );
    }

    // Update contract with invoice
    await ctx.db.patch(args.contractId, {
      creatorInvoice: args.invoice,
    });

    // Get app founders to notify them
    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", contract.appId))
      .collect();

    const campaign = await ctx.db.get(contract.campaignId);
    const user = await ctx.db.get(userId);

    // Create notifications for app founders
    const founderUserIds = appFounders.map((founder) => founder.userId);
    await ctx.runMutation(
      internal.notifications.sendInvoiceUploadNotification,
      {
        founderUserIds,
        creatorName: user?.name || "A creator",
        campaignName: campaign?.name || "campaign",
        contractId: args.contractId,
        appId: contract.appId,
        campaignId: contract.campaignId,
        creatorId: contract.creatorId,
      },
    );

    // Send email notification to app founders
    const founderEmails: string[] = [];
    for (const founder of appFounders) {
      const founderInfo = await ctx.db.get(founder.userId);
      if (founderInfo?.email) {
        founderEmails.push(founderInfo.email);
      }
    }

    if (founderEmails.length > 0) {
      const app = await ctx.db.get(contract.appId);
      await ctx.scheduler.runAfter(
        0,
        internal.email.templates.founderEmail.sendFounderInvoiceUploadEmail,
        {
          appName: app?.name || "Your App",
          creatorName: user?.name || "A creator",
          campaignName: campaign?.name || "campaign",
          contractId: args.contractId,
          founderEmails,
        },
      );
    }

    return { success: true };
  },
});

export const deleteCreatorInvoice = mutation({
  args: {
    contractId: v.id("creatorContracts"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not found");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    // Check if user is the creator of this contract
    const creator = await ctx.db.get(contract.creatorId);
    if (!creator || creator.userId !== userId) {
      throw new ConvexError(
        "You are not authorized to delete invoice for this contract",
      );
    }

    // Check if contract is completed or terminated
    if (contract.status !== "completed" && contract.status !== "terminated") {
      throw new ConvexError(
        "Contract must be completed or terminated to delete invoice",
      );
    }

    // Check if invoice exists
    if (!contract.creatorInvoice) {
      throw new ConvexError("No invoice found to delete");
    }

    // Check if contract has been paid - if so, cannot delete invoice
    if (contract.paidAmount || contract.paymentDate) {
      throw new ConvexError(
        "Cannot delete invoice - payment has already been processed",
      );
    }

    // Remove the invoice from the contract
    await ctx.db.patch(args.contractId, {
      creatorInvoice: undefined,
    });

    // Delete the invoice from storage
    if (isValidStorageId(contract.creatorInvoice)) {
      await ctx.storage.delete(contract.creatorInvoice as Id<"_storage">);
    }

    return { success: true };
  },
});

export const payCreatorContract = mutation({
  args: {
    contractId: v.id("creatorContracts"),
    paymentDate: v.number(),
    paidAmount: v.number(),
    paymentReceipt: v.optional(v.union(v.string(), v.id("_storage"))),
    founderPaymentReceipt: v.optional(v.union(v.string(), v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not found");
    }

    const contract = await ctx.db.get(args.contractId);
    if (!contract) {
      throw new ConvexError("Contract not found");
    }

    if (contract.status !== "completed" && contract.status !== "terminated") {
      throw new ConvexError("Contract is not completed or terminated");
    }

    if (contract.paymentDate) {
      throw new ConvexError("Contract has already been paid");
    }

    // Check if creator has uploaded invoice
    if (!contract.creatorInvoice) {
      throw new ConvexError(
        "Creator must upload their invoice before payment can be processed",
      );
    }

    if (contract.cpmRate?.cutoffPeriod) {
      const contractEndDate = new Date(contract.endDate);
      const cutoffDate = new Date(
        contractEndDate.getTime() +
          contract.cpmRate.cutoffPeriod * 24 * 60 * 60 * 1000,
      );
      if (args.paymentDate < cutoffDate.getTime()) {
        throw new ConvexError(
          `Payment date is before the cutoff period. You need to wait ${contract.cpmRate.cutoffPeriod} days after the contract ends to pay the creator.`,
        );
      }
    }

    const isAppFounder = await ctx.db
      .query("appFounders")
      .withIndex("by_user_and_app", (q) =>
        q.eq("userId", userId).eq("appId", contract.appId),
      )
      .first();

    if (!isAppFounder) {
      throw new ConvexError("You are not authorized to pay this contract");
    }

    const videos = await ctx.db
      .query("contractVideos")
      .withIndex("by_contract", (q) => q.eq("contractId", args.contractId))
      .collect();

    const validVideos = videos.filter(
      (video) => video.status === "approved" || !video.status,
    );

    const earnings = calculateEarningsForContract(contract, validVideos);

    const amountToSendCreator =
      earnings.earningsCPM +
      earnings.earningsPerVideoBonus +
      earnings.earningsFlatFee;

    if (args.paidAmount < amountToSendCreator) {
      throw new ConvexError(
        "Paid amount is insufficient. You need to pay at least " +
          amountToSendCreator +
          " " +
          contract.currency,
      );
    }
    // Get creator info to check if they have bank details
    const creator = await ctx.db.get(contract.creatorId);
    if (!creator) {
      throw new ConvexError("Creator not found");
    }

    const stripeConnectAccount = await ctx.db
      .query("stripeConnectAccounts")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", contract.creatorId))
      .first();

    const creatorUser = await ctx.db.get(creator.userId);
    if (!creatorUser) {
      throw new ConvexError("Creator user not found");
    }
    if (!creatorUser.bankDetails && !stripeConnectAccount) {
      throw new ConvexError(
        "Creator does not have bank details or Stripe Connect account set up",
      );
    }

    // Handle manual payment processing because it is either one or the other
    if (creatorUser.bankDetails) {
      // Charge the founder the 20% platform fee via Stripe based on the larger amount
      const platformFee = Math.max(amountToSendCreator, args.paidAmount) * 0.2; // 20% fee

      try {
        // Schedule the platform fee charge action (it will save the invoice directly to the contract)
        await ctx.scheduler.runAfter(
          1000,
          internal.stripe.chargeFounderPlatformFee,
          {
            contractId: args.contractId,
            founderUserId: userId,
            platformFeeAmount: platformFee,
            currency: contract.currency,
            paymentDate: args.paymentDate,
          },
        );
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        throw new ConvexError(
          `Failed to schedule platform fee charge: ${errorMessage}`,
        );
      }
    }

    await ctx.db.patch(args.contractId, {
      paidAmount: args.paidAmount,
      paymentDate: args.paymentDate,
      paymentReceipt: args.paymentReceipt,
      founderPaymentReceipt: args.founderPaymentReceipt,
    });

    const campaign = await ctx.db.get(contract.campaignId);

    if (creator) {
      const paymentMethod = creatorUser.bankDetails
        ? "manual bank transfer"
        : "Stripe";
      await ctx.db.insert("notifications", {
        userId: creator.userId,
        message: `Payment has been processed via ${paymentMethod} for your ${campaign?.name || "campaign"} partnership. Check your partnership details for the receipt.`,
        isRead: false,
        redirectTo: `/partnerships/${args.contractId}`,
        appId: contract.appId,
        campaignId: contract.campaignId,
        creatorId: contract.creatorId,
      });

      // Send payment confirmation email to creator
      const app = await ctx.db.get(contract.appId);

      if (creatorUser.email) {
        await ctx.scheduler.runAfter(
          0,
          internal.email.templates.creatorEmail.sendPaymentConfirmationEmail,
          {
            email: creatorUser.email,
            appName: app?.name || "Your App",
            campaignName: campaign?.name || "campaign",
            paidAmount: args.paidAmount,
            currency: contract.currency,
            contractId: args.contractId,
          },
        );
      }
    }
  },
});

// Internal mutation to update contract founder invoice
export const updateContractFounderInvoice = internalMutation({
  args: {
    contractId: v.id("creatorContracts"),
    founderPaymentReceipt: v.id("_storage"),
  },
  handler: async (ctx, args): Promise<void> => {
    await ctx.db.patch(args.contractId, {
      founderPaymentReceipt: args.founderPaymentReceipt,
    });
  },
});

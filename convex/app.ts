import { internalQuery, mutation, query } from "@cvx/_generated/server";

import { ConvexError } from "convex/values";
import CryptoJS from "crypto-js";
import { Doc } from "./_generated/dataModel";
import { Id } from "@cvx/_generated/dataModel";
import { User } from "~/types";
import { asyncMap } from "convex-helpers";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "@cvx/_generated/api";
import { v } from "convex/values";

export const getCurrentUserInternal = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    return user;
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx): Promise<User | undefined> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    const [user, creator] = await Promise.all([
      ctx.db.get(userId),
      ctx.db
        .query("creators")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first(),
    ]);

    let creatorSocials = {};
    let creatorPartnerships: (Doc<"creatorContracts"> & {
      campaign: Doc<"campaigns">;
      app: Doc<"apps">;
    })[] = [];

    if (creator) {
      const creatorAuthTokens = await ctx.db
        .query("creatorAuthTokens")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .first();
      if (creatorAuthTokens) {
        creatorSocials = {
          instagram: creatorAuthTokens.instagram?.map((instagram) => ({
            handle: instagram.handle,
            isPublic: instagram.isPublic,
            followerCount: instagram.followerCount,
            postCount: instagram.postCount,
            trackAutomatically: instagram.trackAutomatically,
          })),
          tiktok: creatorAuthTokens.tiktok?.map((tiktok) => ({
            handle: tiktok.handle,
            isPublic: tiktok.isPublic,
            followerCount: tiktok.followerCount,
            postCount: tiktok.postCount,
            trackAutomatically: tiktok.trackAutomatically,
          })),
          youtube: creatorAuthTokens.youtube?.map((youtube) => ({
            handle: youtube.handle,
            isPublic: youtube.isPublic,
            followerCount: youtube.followerCount,
            postCount: youtube.postCount,
            trackAutomatically: youtube.trackAutomatically,
          })),
        };
      }

      const partnerships = await ctx.db
        .query("creatorContracts")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .order("desc")
        .collect();

      const partnershipsWithCampaigns = await asyncMap(
        partnerships,
        async (partnership) => {
          const campaign = await ctx.db.get(partnership.campaignId);
          const app = await ctx.db.get(partnership.appId);
          if (!app || !campaign) {
            return null;
          }
          const logo = await ctx.runQuery(internal.helpers.getAppLogo, {
            ...app,
          });
          if (logo) {
            app.logo = logo;
          }
          return {
            ...partnership,
            campaign,
            app,
          };
        },
      );

      creatorPartnerships = partnershipsWithCampaigns.filter(
        (partnership): partnership is NonNullable<typeof partnership> =>
          partnership !== null,
      );
    }

    const appFounderList = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const appsList = await Promise.all(
      appFounderList.map(async (appFounder) => {
        const app = await ctx.db.get(appFounder.appId);
        if (!app) {
          return null;
        }
        const logo = await ctx.runQuery(internal.helpers.getAppLogo, {
          ...app,
        });
        return {
          ...app,
          logo,
        };
      }),
    );

    if (!user) {
      return;
    }

    const avatarUrl = await ctx.runQuery(internal.helpers.getUserAvatar, {
      ...user,
    });
    return {
      ...user,
      avatarUrl: avatarUrl || undefined,
      creator: creator
        ? {
            ...creator,
            isUGCAcceleratorMember: creator.isUGCAcceleratorMember ?? false,
          }
        : null,
      creatorSocials,
      creatorPartnerships,
      appsList: appsList.filter(
        (app): app is NonNullable<typeof app> => app !== null,
      ),
    };
  },
});

export const updateUserDetails = mutation({
  args: {
    name: v.optional(v.string()),
    placeOfResidence: v.optional(v.string()),
    howDidYouHearAboutUs: v.optional(v.string()),
    contentPlatform: v.optional(
      v.object({
        daily: v.optional(
          v.array(
            v.union(
              v.literal("youtube"),
              v.literal("tiktok"),
              v.literal("instagram"),
              v.literal("youtube-shorts"),
            ),
          ),
        ),
        weekly: v.optional(
          v.array(
            v.union(
              v.literal("youtube"),
              v.literal("tiktok"),
              v.literal("instagram"),
              v.literal("youtube-shorts"),
            ),
          ),
        ),
      }),
    ),
    mainVideoChannelLink: v.optional(v.string()),
    hasBeenPaidForBrandDeal: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }

    const user = await ctx.db.get(userId);

    if (!user) {
      return;
    }

    await ctx.db.patch(userId, {
      name: args.name ?? user.name,
      placeOfResidence: args.placeOfResidence ?? user.placeOfResidence,
      howDidYouHearAboutUs:
        args.howDidYouHearAboutUs ?? user.howDidYouHearAboutUs,
      contentPlatform: args.contentPlatform ?? user.contentPlatform,
      mainVideoChannelLink:
        args.mainVideoChannelLink ?? user.mainVideoChannelLink,
      hasBeenPaidForBrandDeal:
        args.hasBeenPaidForBrandDeal ?? user.hasBeenPaidForBrandDeal,
    });
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("User not found");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

export const updateUserImage = mutation({
  args: {
    imageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    ctx.db.patch(userId, { image: args.imageId });
  },
});

export const removeUserImage = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    ctx.db.patch(userId, { image: undefined });
  },
});

export const deleteCurrentUserAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return;
    }
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (creator) {
      // delete chat messages
      const chatMessages = await ctx.db
        .query("chatMessages")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .collect();

      await asyncMap(chatMessages, async (chatMessage) => {
        await ctx.db.delete(chatMessage._id);
      });

      const creatorAuthTokens = await ctx.db
        .query("creatorAuthTokens")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
        .first();

      if (creatorAuthTokens) {
        await ctx.db.delete(creatorAuthTokens._id);
      }

      await ctx.db.delete(creator._id);
    }

    const appFounders = await ctx.db
      .query("appFounders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    if (appFounders.length > 0) {
      await asyncMap(appFounders, async (appFounder) => {
        // Check if this is the last founder for this app
        const otherFounders = await ctx.db
          .query("appFounders")
          .withIndex("by_app", (q) => q.eq("appId", appFounder.appId))
          .filter((q) => q.neq(q.field("userId"), userId))
          .collect();

        if (otherFounders.length === 0) {
          // This is the last founder, delete the app
          await ctx.db.delete(appFounder.appId);
        }

        await ctx.db.delete(appFounder._id);
      });
    }

    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    await asyncMap(notifications, async (notification) => {
      await ctx.db.delete(notification._id);
    });

    //TODO: delete stripeConnectAccount
    //TODO: delete creatorVideoCommets/Projects/Versions ??
    //TODO: delete creatorContracts ??

    await ctx.db.delete(userId);
    await asyncMap(
      ["resend-otp", "google", "password", "youtube", "instagram", "tiktok"],
      async (provider) => {
        const authAccount = await ctx.db
          .query("authAccounts")
          .withIndex("userIdAndProvider", (q) =>
            q.eq("userId", userId).eq("provider", provider),
          )
          .unique();
        if (!authAccount) {
          return;
        }
        await ctx.db.delete(authAccount._id);
      },
    );
  },
});

// Server-side encryption utilities for sensitive bank data using crypto-js AES
function encryptSensitiveData(data: string): string {
  if (!data) return data;

  const ENCRYPTION_KEY =
    process.env.ENCRYPTION_KEY || "default-key-change-in-production";

  // Use AES encryption from crypto-js
  const encrypted = CryptoJS.AES.encrypt(data, ENCRYPTION_KEY).toString();
  return encrypted;
}

function decryptSensitiveData(encryptedData: string): string {
  if (!encryptedData) return encryptedData;

  const ENCRYPTION_KEY =
    process.env.ENCRYPTION_KEY || "default-key-change-in-production";

  try {
    // Use AES decryption from crypto-js
    const decrypted = CryptoJS.AES.decrypt(encryptedData, ENCRYPTION_KEY);
    return decrypted.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    console.error("Error decrypting data:", error);
    return "";
  }
}

export const updateUserBankDetails = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    homeAddress: v.string(),
    iban: v.optional(v.string()),
    accountNumber: v.string(),
    bicOrSwift: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    // Encrypt sensitive data (including home address for privacy)
    const encryptedBankDetails = {
      firstName: args.firstName, // Keep names unencrypted for display purposes
      lastName: args.lastName,
      homeAddress: encryptSensitiveData(args.homeAddress), // Now encrypted
      iban: args.iban ? encryptSensitiveData(args.iban) : undefined,
      accountNumber: encryptSensitiveData(args.accountNumber),
      bicOrSwift: encryptSensitiveData(args.bicOrSwift),
    };

    await ctx.db.patch(userId, {
      bankDetails: encryptedBankDetails,
    });

    return { success: true };
  },
});

export const getUserBankDetails = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const user = await ctx.db.get(userId);
    if (!user?.bankDetails) {
      return null;
    }

    // Decrypt sensitive data for the user to view
    return {
      firstName: user.bankDetails.firstName,
      lastName: user.bankDetails.lastName,
      homeAddress: decryptSensitiveData(user.bankDetails.homeAddress), // Now decrypted
      iban: user.bankDetails.iban
        ? decryptSensitiveData(user.bankDetails.iban)
        : undefined,
      accountNumber: decryptSensitiveData(user.bankDetails.accountNumber),
      bicOrSwift: decryptSensitiveData(user.bankDetails.bicOrSwift),
    };
  },
});

// Internal query to get bank details for a specific user (for payouts system)
export const getUserBankDetailsInternal = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user?.bankDetails) {
      return null;
    }

    // Decrypt sensitive data
    return {
      firstName: user.bankDetails.firstName,
      lastName: user.bankDetails.lastName,
      homeAddress: decryptSensitiveData(user.bankDetails.homeAddress),
      iban: user.bankDetails.iban
        ? decryptSensitiveData(user.bankDetails.iban)
        : undefined,
      accountNumber: decryptSensitiveData(user.bankDetails.accountNumber),
      bicOrSwift: decryptSensitiveData(user.bankDetails.bicOrSwift),
    };
  },
});

export const getCreatorInvoicesAndPayouts = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("User not authenticated");
    }

    const creator = await ctx.db
      .query("creators")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!creator) {
      return { contracts: [], videos: [] };
    }

    // Get all contracts for this creator
    const contracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_creator", (q) => q.eq("creatorId", creator._id))
      .filter((q) =>
        q.or(
          q.eq(q.field("status"), "completed"),
          q.eq(q.field("status"), "terminated"),
        ),
      )
      .collect();

    // Get contract details with app and campaign info
    const contractsWithDetails = await Promise.all(
      contracts.map(async (contract) => {
        const app = await ctx.db.get(contract.appId);
        const campaign = await ctx.db.get(contract.campaignId);

        // Get invoice URL if it exists
        const creatorInvoiceUrl = contract.creatorInvoice
          ? contract.creatorInvoice.includes("https://")
            ? contract.creatorInvoice
            : await ctx.storage.getUrl(
                contract.creatorInvoice as Id<"_storage">,
              )
          : null;

        const paymentReceiptUrl = contract.paymentReceipt
          ? contract.paymentReceipt.includes("https://")
            ? contract.paymentReceipt
            : await ctx.storage.getUrl(
                contract.paymentReceipt as Id<"_storage">,
              )
          : null;

        return {
          ...contract,
          app: app ? { name: app.name, _id: app._id } : null,
          campaign: campaign
            ? { name: campaign.name, _id: campaign._id }
            : null,
          creatorInvoiceUrl,
          paymentReceiptUrl,
        };
      }),
    );

    return {
      contracts: contractsWithDetails,
    };
  },
});

/**
 * Internal query to get users who have a mainVideoChannelLink with pagination
 * Used for batch processing channel video tracking
 */
export const getUsersWithChannelLinksBatch = internalQuery({
  args: {
    cursor: v.union(v.string(), v.null()),
    numItems: v.number(),
  },
  handler: async (ctx, args) => {
    // Retrieve users in batches for efficient processing
    const { page, continueCursor, isDone } = await ctx.db
      .query("users")
      .filter((q) => q.neq(q.field("mainVideoChannelLink"), undefined))
      .order("desc")
      .paginate(args);

    if (page.length === 0) {
      console.log("No more users to process");
      return {
        users: [],
        continueCursor: null,
        isDone: true,
      };
    }

    // Filter to only include users that have both email and mainVideoChannelLink
    const validUsers = page.filter(
      (user) => user.email && user.mainVideoChannelLink,
    );

    return {
      users: validUsers,
      continueCursor,
      isDone,
    };
  },
});

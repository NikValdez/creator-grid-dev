import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { api, internal } from "./_generated/api";

import { ERRORS } from "~/errors";
import { STRIPE_SECRET_KEY } from "@cvx/env";
import Stripe from "stripe";
import { calculateEarningsForContract } from "./helpers";
import { currencyValidator } from "./schema";
import { getAuthUserId } from "@convex-dev/auth/server";

/**
 * TODO: Uncomment to require Stripe keys.
 * Also remove the `|| ''` from the Stripe constructor.
 */
/*
if (!STRIPE_SECRET_KEY) {
  throw new Error(`Stripe - ${ERRORS.ENVS_NOT_INITIALIZED})`)
}
*/

export const stripe = new Stripe(STRIPE_SECRET_KEY || "", {
  apiVersion: "2024-06-20",
  typescript: true,
});

/**
 * The following functions are prefixed 'PREAUTH' or 'UNAUTH' because they are
 * used as scheduled functions and do not have a currently authenticated user to
 * reference. PREAUTH means a user id is passed in, and must be authorized prior
 * to scheduling the function. UNAUTH means authorization is not required.
 *
 * All PREAUTH and UNAUTH functions should be internal.
 *
 * Note: this is an arbitrary naming convention, feel free to change or remove.
 */

/**
 * Creates a Stripe customer for a user.
 */
export const PREAUTH_updateCustomerId = internalMutation({
  args: {
    userId: v.id("users"),
    customerId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, { customerId: args.customerId });
  },
});

export const PREAUTH_getUserById = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args): Promise<Doc<"users"> | null> => {
    return ctx.db.get(args.userId);
  },
});

// STRIPE - Founder Cards Setup

export const createStripeCustomer = action({
  args: {},
  handler: async (ctx, _): Promise<string> => {
    const userId = await getAuthUserId(ctx);

    if (!userId) throw new ConvexError(ERRORS.STRIPE_CUSTOMER_NOT_CREATED);

    const user: Doc<"users"> | null = await ctx.runQuery(
      internal.stripe.PREAUTH_getUserById,
      {
        userId: userId,
      },
    );

    if (!user) throw new ConvexError(ERRORS.STRIPE_CUSTOMER_NOT_CREATED);

    if (user.customerId) return user.customerId;

    const customer: Stripe.Customer = await stripe.customers.create({
      email: user.email,
      name: user.name,
    });

    if (!customer) throw new ConvexError(ERRORS.STRIPE_CUSTOMER_NOT_CREATED);

    await ctx.runMutation(internal.stripe.PREAUTH_updateCustomerId, {
      userId: userId,
      customerId: customer.id,
    });

    return customer.id;
  },
});

export const connectUserStripeAccount = action({
  args: {
    currency: currencyValidator,
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: args.userId,
    });
    if (!user) throw new Error(ERRORS.STRIPE_CUSTOMER_NOT_CREATED);

    let customerId = user.customerId;

    if (!customerId) {
      const customer: Stripe.Customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
      });

      if (!customer) throw new Error(ERRORS.STRIPE_CUSTOMER_NOT_CREATED);

      await ctx.runMutation(internal.stripe.PREAUTH_updateCustomerId, {
        userId: args.userId,
        customerId: customer.id,
      });

      customerId = customer.id;
    }

    const intent: Stripe.SetupIntent = await stripe.setupIntents.create({
      // To allow saving and retrieving payment methods, provide the Customer ID.
      customer: customerId,
      // In the latest version of the API, specifying the `automatic_payment_methods` parameter is optional because Stripe enables its functionality by default.
      automatic_payment_methods: { enabled: true },
    });

    return intent.client_secret;
  },
});

export const getCustomerSessionClientSecret = action({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: args.userId,
    });

    if (!user || !user.customerId)
      throw new Error(ERRORS.STRIPE_SOMETHING_WENT_WRONG);

    const customerSession = await stripe.customerSessions.create({
      customer: user.customerId,
      components: {
        payment_element: {
          enabled: true,
          features: {
            payment_method_redisplay: "enabled",
            payment_method_save: "enabled",
            payment_method_save_usage: "off_session",
            payment_method_remove: "enabled",
          },
        },
      },
    });

    return customerSession.client_secret;
  },
});

export const createConnectAccountSession = action({
  args: {},
  handler: async (ctx, _): Promise<string> => {
    console.log("🔵 createConnectAccountSession: Starting...");

    const userId = await getAuthUserId(ctx);
    console.log("🔵 createConnectAccountSession: userId =", userId);

    if (!userId) throw new ConvexError("User not authenticated");

    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: userId,
      },
    );
    console.log("🔵 createConnectAccountSession: creator =", creator?._id);

    if (!creator) throw new ConvexError("Could not find creator");

    const stripeConnectAccount = await ctx.runQuery(
      internal.stripe.getStripeConnectAccountByCreatorId,
      {
        creatorId: creator._id,
      },
    );
    console.log(
      "🔵 createConnectAccountSession: stripeConnectAccount =",
      stripeConnectAccount?.accountId,
    );

    if (!stripeConnectAccount)
      throw new ConvexError("Stripe connect account not found");

    console.log(
      "🔵 createConnectAccountSession: Creating account session for account:",
      stripeConnectAccount.accountId,
    );

    const accountSession = await stripe.accountSessions.create({
      account: stripeConnectAccount.accountId,
      components: {
        notification_banner: {
          enabled: true,
        },
        account_management: {
          enabled: true,
          features: {
            external_account_collection: true,
          },
        },
        payouts: {
          enabled: true,
          features: {
            standard_payouts: true,
            instant_payouts: true,
            edit_payout_schedule: true,
          },
        },
        payments: {
          enabled: true,
          features: {
            refund_management: true,
            dispute_management: true,
            capture_payments: true,
          },
        },
        balances: {
          enabled: true,
        },
      },
    });

    console.log(
      "🔵 createConnectAccountSession: Account session created successfully",
    );
    console.log(
      "🔵 createConnectAccountSession: Client secret exists:",
      !!accountSession.client_secret,
    );

    return accountSession.client_secret;
  },
});

export const getCustomerPaymentMethods = action({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: args.userId,
    });

    if (!user || !user.customerId) {
      return { hasPaymentMethod: false, paymentMethods: [] };
    }

    try {
      const paymentMethods: Stripe.ApiList<Stripe.PaymentMethod> =
        await stripe.paymentMethods.list({
          customer: user.customerId,
          type: "card",
        });

      const formattedPaymentMethods = paymentMethods.data.map((pm) => ({
        id: pm.id,
        brand: pm.card?.brand,
        last4: pm.card?.last4,
        expMonth: pm.card?.exp_month,
        expYear: pm.card?.exp_year,
      }));

      return {
        hasPaymentMethod: paymentMethods.data.length > 0,
        paymentMethods: formattedPaymentMethods,
      };
    } catch (error) {
      console.error("Error fetching payment methods:", error);
      return { hasPaymentMethod: false, paymentMethods: [] };
    }
  },
});

// Stripe - Creator Connect Account Setup

export const getStripeConnectAccountByCreatorId = internalQuery({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, args) => {
    return ctx.db
      .query("stripeConnectAccounts")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .first();
  },
});

export const createUpdateStripeConnectAccount = internalMutation({
  args: {
    creatorId: v.id("creators"),
    accountId: v.string(),
  },
  handler: async (ctx, args) => {
    const existingAccount = await ctx.db
      .query("stripeConnectAccounts")
      .withIndex("byCreatorId", (q) => q.eq("creatorId", args.creatorId))
      .first();

    if (!existingAccount) {
      await ctx.db.insert("stripeConnectAccounts", {
        creatorId: args.creatorId,
        accountId: args.accountId,
      });
    } else {
      await ctx.db.patch(existingAccount._id, {
        accountId: args.accountId,
      });
    }
  },
});

export const getUserStripeConnectAccount = action({
  args: {},
  handler: async (ctx, _) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) throw new ConvexError("User not authenticated");

    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: userId,
      },
    );

    if (!creator) throw new ConvexError("Could not find creator");

    const stripeConnectAccount = await ctx.runQuery(
      internal.stripe.getStripeConnectAccountByCreatorId,
      {
        creatorId: creator._id,
      },
    );

    if (!stripeConnectAccount)
      throw new ConvexError("Stripe connect account not found");

    const accountData: Stripe.Account = await stripe.accounts.retrieve(
      stripeConnectAccount.accountId,
    );

    return accountData;
  },
});

export const checkUserStripeConnectAccount = action({
  args: {},
  handler: async (ctx, _) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) return { hasAccount: false, account: null };

    try {
      const creator = await ctx.runQuery(
        internal.creators.getCreatorInternalByUserId,
        {
          userId: userId,
        },
      );

      if (!creator) return { hasAccount: false, account: null };

      const stripeConnectAccount = await ctx.runQuery(
        internal.stripe.getStripeConnectAccountByCreatorId,
        {
          creatorId: creator._id,
        },
      );

      if (!stripeConnectAccount) return { hasAccount: false, account: null };

      const accountData: Stripe.Account = await stripe.accounts.retrieve(
        stripeConnectAccount.accountId,
      );

      return { hasAccount: true, account: accountData };
    } catch (error) {
      console.error("Error checking Stripe Connect account:", error);
      return { hasAccount: false, account: null };
    }
  },
});

export const createStripeConnectAccount = action({
  args: {
    country: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    if (!userId) throw new ConvexError("User not authenticated");

    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByUserId,
      {
        userId: userId,
      },
    );

    if (!creator) throw new ConvexError("Could not find creator");

    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: userId,
    });

    if (!user) throw new ConvexError("Could not find user");

    const existingAccount = await ctx.runQuery(
      internal.stripe.getStripeConnectAccountByCreatorId,
      {
        creatorId: creator._id,
      },
    );

    let accountId = existingAccount?.accountId;

    if (!accountId) {
      const account: Stripe.Account = await stripe.accounts.create({
        business_profile: {
          name: user.name,
        },
        country: args.country,
        controller: {
          losses: {
            payments: "stripe",
          },
          stripe_dashboard: {
            type: "none",
          },
          fees: {
            payer: "application",
          },
          requirement_collection: "stripe",
        },
        capabilities: {
          transfers: {
            requested: true,
          },
          card_payments: {
            requested: true,
          },
        },
      });

      await ctx.runMutation(internal.stripe.createUpdateStripeConnectAccount, {
        creatorId: creator._id,
        accountId: account.id,
      });

      accountId = account.id;
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url:
        process.env.NODE_ENVIRONMENT === "production"
          ? "https://creatorgrid.io/dashboard/settings/billing"
          : "http://localhost:5173/dashboard/settings/billing",
      return_url:
        process.env.NODE_ENVIRONMENT === "production"
          ? "https://creatorgrid.io/dashboard/settings/billing"
          : "http://localhost:5173/dashboard/settings/billing",
      type: "account_onboarding",
    });

    return accountLink.url;
  },
});

// Stripe - Payment

export const makePayment = action({
  args: {
    contractId: v.id("creatorContracts"),
    videoIds: v.optional(v.array(v.id("contractVideos"))), // for payments of specific videos (challenge campaigns)
  },
  handler: async (ctx, args) => {
    const contract = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!contract) throw new ConvexError("Contract not found");

    const founderId = await ctx.runQuery(
      api.helpers.isCampaignFounderOrCampaignCreator,
      {
        campaignId: contract.campaignId,
        accountType: "founder",
      },
    );

    if (!founderId) throw new ConvexError("User is not a founder");

    // check stripe connect account
    const stripeConnectAccount = await ctx.runQuery(
      internal.stripe.getStripeConnectAccountByCreatorId,
      {
        creatorId: contract.creatorId,
      },
    );

    if (!stripeConnectAccount)
      throw new ConvexError("Stripe connect account not found");

    const accountData = await stripe.accounts.retrieve(
      stripeConnectAccount.accountId,
    );

    if (!accountData) throw new ConvexError("Stripe connect account not found");

    if (!accountData.charges_enabled || !accountData.details_submitted)
      throw new ConvexError("Stripe connect account onboarding not complete");

    // check founder has card connected

    const paymentMethods = await ctx.runAction(
      api.stripe.getCustomerPaymentMethods,
      {
        userId: founderId as Id<"users">,
      },
    );

    if (!paymentMethods.hasPaymentMethod)
      throw new ConvexError("Founder has no payment method connected");

    // check if contract has ended and has invoice and hasn't been paid yet

    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: contract.campaignId,
      },
    );

    if (!campaign) throw new ConvexError("Campaign not found");

    const contractEnded = new Date(contract.endDate) < new Date();

    if (!contractEnded) throw new ConvexError("Contract has not ended");

    const cutoffPeriod = contract.cpmRate?.cutoffPeriod ?? 0;
    const cutoffDate = new Date(
      contract.endDate + cutoffPeriod * 24 * 60 * 60 * 1000,
    );

    if (cutoffDate > new Date()) {
      throw new ConvexError(
        `Payment cannot be processed until ${cutoffPeriod} days after contract end date (${new Date(cutoffDate).toLocaleDateString()})`,
      );
    }

    if (!contract.creatorInvoice)
      throw new ConvexError("Contract has not uploaded an invoice");

    if (contract.paymentDate)
      throw new ConvexError("Contract has already been paid");

    const videosBeforeUpdate = await ctx.runQuery(
      internal.videos.getVideosByContractId,
      {
        contractId: args.contractId,
      },
    );

    for (const video of videosBeforeUpdate) {
      await ctx.runAction(internal.videos.updateVideoStats, {
        contractVideoId: video._id,
      });
    }

    const videosAfterUpdate = await ctx.runQuery(
      internal.videos.getVideosByContractId,
      {
        contractId: args.contractId,
      },
    );

    const earnings = calculateEarningsForContract(contract, videosAfterUpdate);

    const user = await ctx.runQuery(internal.stripe.PREAUTH_getUserById, {
      userId: founderId as Id<"users">,
    });

    if (!user) throw new ConvexError("User not found");

    try {
      const amountToChargeFounder =
        (earnings.earningsCPM +
          earnings.earningsPerVideoBonus +
          earnings.earningsFlatFee) *
        1.2;
      const amountToSendCreator =
        earnings.earningsCPM +
        earnings.earningsPerVideoBonus +
        earnings.earningsFlatFee;

      const intent = await stripe.paymentIntents.create({
        amount: amountToChargeFounder * 100,
        currency: contract.currency,
        customer: user.customerId,
        payment_method: paymentMethods.paymentMethods[0].id,
        transfer_data: {
          amount: amountToSendCreator * 100,
          destination: stripeConnectAccount.accountId,
        },
        on_behalf_of: stripeConnectAccount.accountId,
        off_session: true,
        confirm: true,
      });

      console.log(intent);

      let receiptUrl = null;
      if (intent.latest_charge) {
        const charge = await stripe.charges.retrieve(
          typeof intent.latest_charge === "string"
            ? intent.latest_charge
            : intent.latest_charge.id,
        );
        receiptUrl = charge.receipt_url;
      }

      if (intent.status === "succeeded") {
        await ctx.runMutation(api.payouts.payCreatorContract, {
          contractId: args.contractId,
          paidAmount: intent.amount / 100,
          paymentDate: Date.now(),
          paymentReceipt:
            receiptUrl ??
            "https://user-images.githubusercontent.com/23213295/89734573-da222400-da54-11ea-9041-e3309abbd241.png",
        });
      }

      console.log("Payment complete! ✅");
    } catch (error) {
      console.error("Error creating payment intent:", error);
      throw new ConvexError("Error creating payment intent");
    }
  },
});

import { ConvexError, v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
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

export const getAppFoundersByAppId = internalQuery({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", args.appId))
      .collect();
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

export const generatePaymentInvoices = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
    founderUserId: v.id("users"),
    amountToChargeFounder: v.number(),
    amountToSendCreator: v.number(),
    currency: currencyValidator,
    paymentDate: v.number(),
  },
  handler: async (ctx, args) => {
    // Get contract details
    const contract = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      {
        contractId: args.contractId,
      },
    );

    if (!contract) throw new ConvexError("Contract not found");

    // Get app details
    const app = await ctx.runQuery(internal.apps.getAppInternal, {
      appId: contract.appId,
    });

    if (!app) throw new ConvexError("App not found");

    // Get campaign details
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      {
        campaignId: contract.campaignId,
      },
    );

    if (!campaign) throw new ConvexError("Campaign not found");

    // Get creator details
    const creator = await ctx.runQuery(
      internal.creators.getCreatorInternalByCreatorId,
      {
        creatorId: contract.creatorId,
      },
    );

    if (!creator) throw new ConvexError("Creator not found");

    const creatorUser = await ctx.runQuery(
      internal.stripe.PREAUTH_getUserById,
      {
        userId: creator.userId,
      },
    );

    if (!creatorUser) throw new ConvexError("Creator user not found");

    // Get app founders for founder invoice
    const appFounders = await ctx.runQuery(
      internal.stripe.getAppFoundersByAppId,
      {
        appId: contract.appId,
      },
    );

    if (!appFounders || appFounders.length === 0) {
      throw new ConvexError("App founders not found");
    }

    const founderUser = await ctx.runQuery(
      internal.stripe.PREAUTH_getUserById,
      {
        userId: args.founderUserId,
      },
    );

    if (!founderUser) throw new ConvexError("Founder user not found");

    // Helper functions
    const formatCurrency = (amount: number, currency: string) => {
      const currencySymbols: Record<string, string> = {
        usd: "$",
        eur: "€",
        gbp: "£",
      };
      return `${currencySymbols[currency] || "$"}${amount.toFixed(2)}`;
    };

    const formatDate = (timestamp: number) => {
      return new Date(timestamp).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    };

    const generateInvoiceNumber = () => {
      // Use Unix timestamp to ensure uniqueness (almost 0% chance of collision)
      return args.paymentDate.toString();
    };

    const invoiceNumber = generateInvoiceNumber();

    // Company logo temporarily disabled due to performance issues with large base64
    const logoBase64 = null;

    // Create Creator Invoice
    const creatorPdfDoc = await PDFDocument.create();
    const creatorPage = creatorPdfDoc.addPage([612, 792]); // US Letter size
    const font = await creatorPdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await creatorPdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Embed logo if available
    let logoImage;
    if (logoBase64) {
      try {
        logoImage = await creatorPdfDoc.embedPng(logoBase64);
      } catch (error) {
        console.warn("Failed to embed logo:", error);
      }
    }

    // Colors
    const primaryColor = rgb(0.1, 0.1, 0.1); // Dark gray for text
    const secondaryColor = rgb(0.5, 0.5, 0.5); // Light gray for secondary text
    const accentColor = rgb(0.2, 0.4, 0.8); // Blue for accent
    const successColor = rgb(0.1, 0.6, 0.1); // Green for money

    // Header with company info
    creatorPage.drawRectangle({
      x: 0,
      y: 720,
      width: 612,
      height: 72,
      color: rgb(0.97, 0.97, 0.97),
    });

    // Draw logo if available
    let logoWidth = 0;
    if (logoImage) {
      const logoHeight = 40;
      logoWidth = (logoImage.width / logoImage.height) * logoHeight;
      creatorPage.drawImage(logoImage, {
        x: 50,
        y: 745,
        width: logoWidth,
        height: logoHeight,
      });
    }

    creatorPage.drawText("CreatorGrid", {
      x: logoWidth ? 60 + logoWidth : 50,
      y: 760,
      size: 24,
      font: boldFont,
      color: accentColor,
    });

    creatorPage.drawText("Creator Payment Invoice", {
      x: logoWidth ? 60 + logoWidth : 50,
      y: 735,
      size: 14,
      font: font,
      color: primaryColor,
    });

    // Invoice details in top right
    creatorPage.drawText(`Invoice #${invoiceNumber}`, {
      x: 450,
      y: 760,
      size: 12,
      font: boldFont,
      color: primaryColor,
    });

    creatorPage.drawText(formatDate(args.paymentDate), {
      x: 450,
      y: 742,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    // Payment to section
    creatorPage.drawText("Payment To", {
      x: 50,
      y: 680,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    creatorPage.drawText(creatorUser.name || "Creator", {
      x: 50,
      y: 660,
      size: 13,
      font: font,
      color: primaryColor,
    });

    creatorPage.drawText(creatorUser.email || "", {
      x: 50,
      y: 642,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    // Payment from section
    creatorPage.drawText("Payment From", {
      x: 320,
      y: 680,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    creatorPage.drawText(app.name, {
      x: 320,
      y: 660,
      size: 13,
      font: font,
      color: primaryColor,
    });

    creatorPage.drawText(founderUser.email || "", {
      x: 320,
      y: 642,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    // Divider line
    creatorPage.drawLine({
      start: { x: 50, y: 620 },
      end: { x: 562, y: 620 },
      thickness: 1,
      color: rgb(0.9, 0.9, 0.9),
    });

    // Contract details section
    creatorPage.drawText("Contract Details", {
      x: 50,
      y: 590,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    const contractDetails = [
      `Campaign: ${campaign.name}`,
      `Contract Period: ${formatDate(contract.startDate)} - ${formatDate(contract.endDate)}`,
    ];

    contractDetails.forEach((detail, index) => {
      creatorPage.drawText(detail, {
        x: 50,
        y: 570 - index * 18,
        size: 11,
        font: font,
        color: primaryColor,
      });
    });

    // Payment summary box
    creatorPage.drawRectangle({
      x: 40,
      y: 420,
      width: 532,
      height: 80,
      color: rgb(0.98, 1, 0.98),
      borderColor: successColor,
      borderWidth: 1,
    });

    creatorPage.drawText("Amount Received", {
      x: 60,
      y: 480,
      size: 16,
      font: boldFont,
      color: primaryColor,
    });

    creatorPage.drawText(
      formatCurrency(args.amountToSendCreator, args.currency),
      {
        x: 60,
        y: 450,
        size: 28,
        font: boldFont,
        color: successColor,
      },
    );

    creatorPage.drawText("Payment processed via Stripe Connect", {
      x: 60,
      y: 432,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    // Footer
    creatorPage.drawRectangle({
      x: 0,
      y: 0,
      width: 612,
      height: 60,
      color: rgb(0.97, 0.97, 0.97),
    });

    creatorPage.drawText("Questions? Contact us at admin@creatorgrid.io", {
      x: 50,
      y: 35,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    creatorPage.drawText("Powered by CreatorGrid", {
      x: 50,
      y: 20,
      size: 10,
      font: font,
      color: secondaryColor,
    });

    // Generate Creator PDF
    const creatorPdfBytes = await creatorPdfDoc.save();

    // Create Founder Receipt
    const founderPdfDoc = await PDFDocument.create();
    const founderPage = founderPdfDoc.addPage([612, 792]);
    const founderFont = await founderPdfDoc.embedFont(StandardFonts.Helvetica);
    const founderBoldFont = await founderPdfDoc.embedFont(
      StandardFonts.HelveticaBold,
    );

    // Embed logo for founder receipt
    let founderLogoImage;
    if (logoBase64) {
      try {
        founderLogoImage = await founderPdfDoc.embedPng(logoBase64);
      } catch (error) {
        console.warn("Failed to embed logo in founder receipt:", error);
      }
    }

    // Header with company info
    founderPage.drawRectangle({
      x: 0,
      y: 720,
      width: 612,
      height: 72,
      color: rgb(0.97, 0.97, 0.97),
    });

    // Draw logo if available
    let founderLogoWidth = 0;
    if (founderLogoImage) {
      const logoHeight = 40;
      founderLogoWidth =
        (founderLogoImage.width / founderLogoImage.height) * logoHeight;
      founderPage.drawImage(founderLogoImage, {
        x: 50,
        y: 745,
        width: founderLogoWidth,
        height: logoHeight,
      });
    }

    founderPage.drawText("CreatorGrid", {
      x: founderLogoWidth ? 60 + founderLogoWidth : 50,
      y: 760,
      size: 24,
      font: founderBoldFont,
      color: accentColor,
    });

    founderPage.drawText("Payment Receipt", {
      x: founderLogoWidth ? 60 + founderLogoWidth : 50,
      y: 735,
      size: 14,
      font: founderFont,
      color: primaryColor,
    });

    // Receipt details in top right
    founderPage.drawText(`Receipt #${invoiceNumber}`, {
      x: 450,
      y: 760,
      size: 12,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText(formatDate(args.paymentDate), {
      x: 450,
      y: 742,
      size: 11,
      font: founderFont,
      color: secondaryColor,
    });

    // Bill to section
    founderPage.drawText("Paid By", {
      x: 50,
      y: 680,
      size: 14,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText(founderUser.name || "App Founder", {
      x: 50,
      y: 660,
      size: 13,
      font: founderFont,
      color: primaryColor,
    });

    founderPage.drawText(founderUser.email || "", {
      x: 50,
      y: 642,
      size: 11,
      font: founderFont,
      color: secondaryColor,
    });

    // Service provider section
    founderPage.drawText("Service Provider", {
      x: 320,
      y: 680,
      size: 14,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText(creatorUser.name || "Creator", {
      x: 320,
      y: 660,
      size: 13,
      font: founderFont,
      color: primaryColor,
    });

    founderPage.drawText(creatorUser.email || "", {
      x: 320,
      y: 642,
      size: 11,
      font: founderFont,
      color: secondaryColor,
    });

    // Divider line
    founderPage.drawLine({
      start: { x: 50, y: 620 },
      end: { x: 562, y: 620 },
      thickness: 1,
      color: rgb(0.9, 0.9, 0.9),
    });

    // Contract details section
    founderPage.drawText("Payment Details", {
      x: 50,
      y: 590,
      size: 14,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText(`Campaign: ${campaign.name}`, {
      x: 50,
      y: 570,
      size: 11,
      font: founderFont,
      color: primaryColor,
    });

    founderPage.drawText(
      `Contract Period: ${formatDate(contract.startDate)} - ${formatDate(contract.endDate)}`,
      {
        x: 50,
        y: 552,
        size: 11,
        font: founderFont,
        color: primaryColor,
      },
    );

    // Payment breakdown table
    founderPage.drawRectangle({
      x: 50,
      y: 480,
      width: 512,
      height: 20,
      color: rgb(0.95, 0.95, 0.95),
    });

    founderPage.drawText("Description", {
      x: 60,
      y: 486,
      size: 11,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText("Amount", {
      x: 480,
      y: 486,
      size: 11,
      font: founderBoldFont,
      color: primaryColor,
    });

    // Payment rows
    const paymentRows = [
      {
        description: "Creator Payment",
        amount: formatCurrency(args.amountToSendCreator, args.currency),
      },
      {
        description: "Platform Fee (20%)",
        amount: formatCurrency(
          args.amountToChargeFounder - args.amountToSendCreator,
          args.currency,
        ),
      },
    ];

    paymentRows.forEach((row, index) => {
      const y = 465 - index * 18;
      founderPage.drawText(row.description, {
        x: 60,
        y: y,
        size: 11,
        font: founderFont,
        color: primaryColor,
      });

      founderPage.drawText(row.amount, {
        x: 480,
        y: y,
        size: 11,
        font: founderFont,
        color: primaryColor,
      });
    });

    // Total line
    founderPage.drawLine({
      start: { x: 50, y: 425 },
      end: { x: 562, y: 425 },
      thickness: 1,
      color: rgb(0.9, 0.9, 0.9),
    });

    // Total amount box
    founderPage.drawRectangle({
      x: 40,
      y: 350,
      width: 532,
      height: 60,
      color: rgb(1, 0.98, 0.98),
      borderColor: rgb(0.8, 0.2, 0.2),
      borderWidth: 1,
    });

    founderPage.drawText("Total Charged", {
      x: 60,
      y: 385,
      size: 16,
      font: founderBoldFont,
      color: primaryColor,
    });

    founderPage.drawText(
      formatCurrency(args.amountToChargeFounder, args.currency),
      {
        x: 60,
        y: 360,
        size: 24,
        font: founderBoldFont,
        color: rgb(0.8, 0.2, 0.2),
      },
    );

    // Footer
    founderPage.drawRectangle({
      x: 0,
      y: 0,
      width: 612,
      height: 80,
      color: rgb(0.97, 0.97, 0.97),
    });

    founderPage.drawText("Payment processed through Stripe", {
      x: 50,
      y: 55,
      size: 11,
      font: founderFont,
      color: secondaryColor,
    });

    founderPage.drawText(
      "Platform fee includes payment processing and service charges",
      {
        x: 50,
        y: 40,
        size: 10,
        font: founderFont,
        color: secondaryColor,
      },
    );

    founderPage.drawText("Questions? Contact us at admin@creatorgrid.io", {
      x: 50,
      y: 25,
      size: 11,
      font: founderFont,
      color: secondaryColor,
    });

    founderPage.drawText("Powered by CreatorGrid", {
      x: 50,
      y: 10,
      size: 10,
      font: founderFont,
      color: secondaryColor,
    });

    // Generate Founder PDF
    const founderPdfBytes = await founderPdfDoc.save();

    // Upload Creator Invoice
    const creatorUploadUrl = await ctx.storage.generateUploadUrl();
    const creatorUploadResponse = await fetch(creatorUploadUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: creatorPdfBytes,
    });

    if (!creatorUploadResponse.ok) {
      throw new ConvexError("Failed to upload creator invoice");
    }

    const { storageId: creatorInvoiceId } = await creatorUploadResponse.json();

    // Upload Founder Invoice
    const founderUploadUrl = await ctx.storage.generateUploadUrl();
    const founderUploadResponse = await fetch(founderUploadUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: founderPdfBytes,
    });

    if (!founderUploadResponse.ok) {
      throw new ConvexError("Failed to upload founder invoice");
    }

    const { storageId: founderInvoiceId } = await founderUploadResponse.json();

    return {
      creatorInvoiceId,
      founderInvoiceId,
    };
  },
});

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
        amount: Math.round(amountToChargeFounder * 100),
        currency: contract.currency,
        customer: user.customerId,
        payment_method: paymentMethods.paymentMethods[0].id,
        transfer_data: {
          amount: Math.round(amountToSendCreator * 100),
          destination: stripeConnectAccount.accountId,
        },
        on_behalf_of: stripeConnectAccount.accountId,
        off_session: true,
        confirm: true,
      });

      console.log(intent);

      if (intent.status === "succeeded") {
        // Generate invoices instead of using Stripe receipt
        const invoices = await ctx.runAction(
          internal.stripe.generatePaymentInvoices,
          {
            contractId: args.contractId,
            founderUserId: founderId as Id<"users">,
            amountToChargeFounder: amountToChargeFounder,
            amountToSendCreator: amountToSendCreator,
            currency: contract.currency,
            paymentDate: Date.now(),
          },
        );

        await ctx.runMutation(api.payouts.payCreatorContract, {
          contractId: args.contractId,
          paidAmount: intent.amount / 100,
          paymentDate: Date.now(),
          paymentReceipt: invoices.creatorInvoiceId,
          founderPaymentReceipt: invoices.founderInvoiceId,
        });
      }

      console.log("Payment complete! ✅");
    } catch (error: unknown) {
      console.error("Error creating payment intent:", error);

      // Handle specific Stripe errors with more helpful messages
      if (error && typeof error === "object" && "type" in error) {
        const stripeError = error as {
          type: string;
          code?: string;
          decline_code?: string;
          message?: string;
        };

        if (stripeError.type === "StripeCardError") {
          if (stripeError.code === "card_declined") {
            const declineCode = stripeError.decline_code;
            switch (declineCode) {
              case "insufficient_funds":
                throw new ConvexError(
                  "Payment failed: Insufficient funds on the card.",
                );
              case "try_again_later":
                throw new ConvexError(
                  "Payment failed: Card was declined. Please try again later or contact your bank.",
                );
              case "do_not_honor":
                throw new ConvexError(
                  "Payment failed: Card was declined by your bank. Please contact your bank or try a different card.",
                );
              case "fraudulent":
                throw new ConvexError(
                  "Payment failed: Transaction was flagged as potentially fraudulent. Please contact your bank.",
                );
              default:
                throw new ConvexError(
                  `Payment failed: Your card was declined (${declineCode}). Please try a different card or contact your bank.`,
                );
            }
          }
          throw new ConvexError(
            `Payment failed: ${stripeError.message || "Card error"}`,
          );
        }

        if (stripeError.type === "StripeInvalidRequestError") {
          throw new ConvexError(
            `Payment setup error: ${stripeError.message || "Invalid request"}`,
          );
        }
      }

      // Generic error for other cases
      throw new ConvexError(
        "Payment failed. Please try again or contact support.",
      );
    }
  },
});

// Charge founder platform fee for manual bank transfer payments
export const chargeFounderPlatformFee = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
    founderUserId: v.id("users"),
    platformFeeAmount: v.number(),
    currency: currencyValidator,
    paymentDate: v.number(),
  },
  handler: async (ctx, args): Promise<void> => {
    // Get contract details
    const contract = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      { contractId: args.contractId },
    );

    if (!contract) throw new ConvexError("Contract not found");

    // Get founder user details
    const founderUser = await ctx.runQuery(
      internal.stripe.PREAUTH_getUserById,
      { userId: args.founderUserId },
    );

    if (!founderUser || !founderUser.customerId) {
      throw new ConvexError("Founder user not found or no Stripe customer ID");
    }

    // Get payment methods for the founder
    const paymentMethods = await ctx.runAction(
      api.stripe.getCustomerPaymentMethods,
      { userId: args.founderUserId },
    );

    if (
      !paymentMethods.hasPaymentMethod ||
      paymentMethods.paymentMethods.length === 0
    ) {
      throw new ConvexError("Founder must have a payment method on file");
    }

    try {
      // Charge the platform fee
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(args.platformFeeAmount * 100), // Convert to cents
        currency: args.currency,
        customer: founderUser.customerId,
        payment_method: paymentMethods.paymentMethods[0].id,
        off_session: true,
        confirm: true,
        description: `Platform fee for manual payment - Contract ${args.contractId}`,
      });

      if (intent.status === "succeeded") {
        // Generate platform fee invoice
        const invoices: { founderInvoiceId: Id<"_storage"> } =
          await ctx.runAction(internal.stripe.generateManualPaymentInvoices, {
            contractId: args.contractId,
            founderUserId: args.founderUserId,
            platformFeeAmount: args.platformFeeAmount,
            currency: args.currency,
            paymentDate: args.paymentDate,
          });

        // Save the founder invoice directly to the contract
        await ctx.runMutation(internal.payouts.updateContractFounderInvoice, {
          contractId: args.contractId,
          founderPaymentReceipt: invoices.founderInvoiceId,
        });

        console.log(
          "Platform fee charged successfully for manual payment and invoice saved to contract",
        );
      } else {
        throw new ConvexError("Platform fee payment failed");
      }
    } catch (error: unknown) {
      console.error("Error charging platform fee:", error);

      // Handle specific Stripe errors with more helpful messages
      if (error && typeof error === "object" && "type" in error) {
        const stripeError = error as {
          type: string;
          code?: string;
          decline_code?: string;
          message?: string;
        };

        if (stripeError.type === "StripeCardError") {
          if (stripeError.code === "card_declined") {
            const declineCode = stripeError.decline_code;
            switch (declineCode) {
              case "insufficient_funds":
                throw new ConvexError(
                  "Platform fee payment failed: Insufficient funds on the card.",
                );
              case "try_again_later":
                throw new ConvexError(
                  "Platform fee payment failed: Card was declined. Please try again later or contact your bank.",
                );
              case "do_not_honor":
                throw new ConvexError(
                  "Platform fee payment failed: Card was declined by your bank. Please contact your bank or try a different card.",
                );
              case "fraudulent":
                throw new ConvexError(
                  "Platform fee payment failed: Transaction was flagged as potentially fraudulent. Please contact your bank.",
                );
              default:
                throw new ConvexError(
                  `Platform fee payment failed: Your card was declined (${declineCode}). Please try a different card or contact your bank.`,
                );
            }
          }
          throw new ConvexError(
            `Platform fee payment failed: ${stripeError.message || "Card error"}`,
          );
        }

        if (stripeError.type === "StripeInvalidRequestError") {
          throw new ConvexError(
            `Platform fee setup error: ${stripeError.message || "Invalid request"}`,
          );
        }
      }

      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      throw new ConvexError(`Platform fee charge failed: ${errorMessage}`);
    }
  },
});

// Generate invoices for manual payment (platform fee invoice for founder)
export const generateManualPaymentInvoices = internalAction({
  args: {
    contractId: v.id("creatorContracts"),
    founderUserId: v.id("users"),
    platformFeeAmount: v.number(),
    currency: currencyValidator,
    paymentDate: v.number(),
  },
  handler: async (ctx, args): Promise<{ founderInvoiceId: Id<"_storage"> }> => {
    // Get contract details
    const contract = await ctx.runQuery(
      internal.partnerships.getPartnershipInternal,
      { contractId: args.contractId },
    );

    if (!contract) throw new ConvexError("Contract not found");

    // Get app details
    const app = await ctx.runQuery(internal.apps.getAppInternal, {
      appId: contract.appId,
    });

    if (!app) throw new ConvexError("App not found");

    // Get campaign details
    const campaign = await ctx.runQuery(
      internal.campaigns.getCampaignInternal,
      { campaignId: contract.campaignId },
    );

    if (!campaign) throw new ConvexError("Campaign not found");

    // Get founder user details
    const founderUser = await ctx.runQuery(
      internal.stripe.PREAUTH_getUserById,
      { userId: args.founderUserId },
    );

    if (!founderUser) throw new ConvexError("Founder user not found");

    // Helper functions
    const formatCurrency = (amount: number, currency: string) => {
      const currencySymbols: Record<string, string> = {
        usd: "$",
        eur: "€",
        gbp: "£",
      };
      return `${currencySymbols[currency] || "$"}${amount.toFixed(2)}`;
    };

    const formatDate = (timestamp: number) => {
      return new Date(timestamp).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    };

    const generateInvoiceNumber = () => {
      return args.paymentDate.toString() + "_platform_fee";
    };

    const invoiceNumber = generateInvoiceNumber();

    // Create Platform Fee Invoice for Founder
    const founderPdfDoc = await PDFDocument.create();
    const founderPage = founderPdfDoc.addPage([612, 792]); // US Letter size
    const font = await founderPdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await founderPdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Colors
    const primaryColor = rgb(0.1, 0.1, 0.1);
    const secondaryColor = rgb(0.5, 0.5, 0.5);

    // Header
    founderPage.drawRectangle({
      x: 0,
      y: 720,
      width: 612,
      height: 72,
      color: rgb(0.97, 0.97, 0.97),
    });

    founderPage.drawText("PLATFORM FEE INVOICE", {
      x: 50,
      y: 750,
      size: 20,
      font: boldFont,
      color: primaryColor,
    });

    founderPage.drawText(`Invoice #: ${invoiceNumber}`, {
      x: 50,
      y: 730,
      size: 12,
      font: font,
      color: secondaryColor,
    });

    founderPage.drawText(`Date: ${formatDate(args.paymentDate)}`, {
      x: 400,
      y: 730,
      size: 12,
      font: font,
      color: secondaryColor,
    });

    // Bill to section
    founderPage.drawText("Bill To:", {
      x: 50,
      y: 680,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    founderPage.drawText(founderUser.name || "App Founder", {
      x: 50,
      y: 660,
      size: 12,
      font: font,
      color: primaryColor,
    });

    founderPage.drawText(founderUser.email || "", {
      x: 50,
      y: 645,
      size: 12,
      font: font,
      color: secondaryColor,
    });

    // Service details
    founderPage.drawText("Service Details:", {
      x: 50,
      y: 600,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    founderPage.drawText(`Manual Payment Processing Fee`, {
      x: 50,
      y: 580,
      size: 12,
      font: font,
      color: primaryColor,
    });

    founderPage.drawText(`Campaign: ${campaign.name}`, {
      x: 50,
      y: 565,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    founderPage.drawText(`App: ${app.name}`, {
      x: 50,
      y: 550,
      size: 11,
      font: font,
      color: secondaryColor,
    });

    // Amount box
    founderPage.drawRectangle({
      x: 40,
      y: 450,
      width: 532,
      height: 60,
      color: rgb(0.98, 0.98, 1),
      borderColor: rgb(0.2, 0.2, 0.8),
      borderWidth: 1,
    });

    founderPage.drawText("Platform Fee (20%)", {
      x: 60,
      y: 485,
      size: 14,
      font: boldFont,
      color: primaryColor,
    });

    founderPage.drawText(
      formatCurrency(args.platformFeeAmount, args.currency),
      {
        x: 60,
        y: 465,
        size: 20,
        font: boldFont,
        color: rgb(0.2, 0.2, 0.8),
      },
    );

    // Footer
    founderPage.drawText("Thank you for using CreatorGrid", {
      x: 50,
      y: 100,
      size: 12,
      font: font,
      color: secondaryColor,
    });

    founderPage.drawText(
      "This fee covers manual payment processing and platform services",
      {
        x: 50,
        y: 85,
        size: 10,
        font: font,
        color: secondaryColor,
      },
    );

    // Generate PDF
    const founderPdfBytes = await founderPdfDoc.save();

    // Upload Founder Invoice
    const founderUploadUrl = await ctx.storage.generateUploadUrl();
    const founderUploadResponse = await fetch(founderUploadUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: founderPdfBytes,
    });

    if (!founderUploadResponse.ok) {
      throw new ConvexError("Failed to upload founder platform fee invoice");
    }

    const { storageId: founderInvoiceId } = await founderUploadResponse.json();

    return {
      founderInvoiceId,
    };
  },
});

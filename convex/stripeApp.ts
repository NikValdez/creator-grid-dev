import { ConvexError, v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";

import { STRIPE_AFFILIATE_SECRET_KEY } from "./env";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

interface StripeOAuthTokenResponse {
  access_token: string;
  refresh_token: string;
  stripe_publishable_key: string;
  stripe_user_id: string;
  livemode: boolean;
  scope: string;
  token_type: string;
}

interface StripeCoupon {
  id: string;
  name?: string;
  percent_off?: number;
  amount_off?: number;
  currency?: string;
  duration: string;
  duration_in_months?: number;
  max_redemptions?: number;
  times_redeemed?: number;
  redeem_by?: number;
  created: number;
  valid: boolean;
}

interface StripeListResponse<T> {
  object: string;
  data: T[];
  has_more: boolean;
  total_count?: number;
}

interface StripeProduct {
  id: string;
  object: string;
  active: boolean;
  created: number;
  default_price?: string;
  description?: string;
  images: string[];
  livemode: boolean;
  metadata: Record<string, string>;
  name: string;
  package_dimensions?: {
    height: number;
    length: number;
    weight: number;
    width: number;
  } | null;
  shippable?: boolean;
  statement_descriptor?: string;
  tax_code?: string;
  type: string;
  unit_label?: string;
  updated: number;
  url?: string;
}

interface StripeProductWithPrices extends StripeProduct {
  prices: {
    id: string;
    object: string;
    active: boolean;
    currency: string;
    unit_amount: number;
    product: string;
  }[];
}

interface StripePromotionCode {
  id: string;
  object: string;
  active: boolean;
  code: string;
  coupon: {
    id: string;
    name?: string;
    percent_off?: number;
    amount_off?: number;
    currency?: string;
    duration: string;
    duration_in_months?: number;
    max_redemptions?: number;
    times_redeemed?: number;
  };
  created: number;
  customer?: string;
  expires_at?: number;
  livemode: boolean;
  max_redemptions?: number;
  metadata: Record<string, string>;
  restrictions: {
    first_time_transaction: boolean;
    minimum_amount?: number;
    minimum_amount_currency?: string;
  };
  times_redeemed: number;
}

interface StripeCheckoutSession {
  id: string;
  object: string;
  status: string;
  amount_total: number;
  currency: string;
  created: number;
  customer_details?: {
    email?: string;
  };
  discounts?: Array<{
    coupon?: string;
    promotion_code?: string;
  }>;
  total_details?: {
    breakdown?: {
      discount?: {
        promotion_code?: {
          id: string;
        };
      };
    };
  };
  payment_intent?: string;
  metadata?: Record<string, string>;
}

interface StripeCharge {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created: number;
  metadata: Record<string, string>;
  billing_details?: {
    email?: string;
  };
  receipt_email?: string;
  description?: string;
}

/**
 * Exchange OAuth authorization code for access and refresh tokens
 */
export const exchangeOAuthCode = action({
  args: {
    code: v.string(),
    appId: v.id("apps"),
  },
  handler: async (ctx, { code, appId }) => {
    console.log("🔍 BACKEND: exchangeOAuthCode started", {
      codeLength: code?.length,
      appId,
    });

    const userId = await getAuthUserId(ctx);
    console.log("👤 BACKEND: User ID retrieved:", userId);

    if (!userId) {
      console.error("❌ BACKEND: No user ID - unauthorized");
      throw new ConvexError("Unauthorized");
    }

    if (!STRIPE_AFFILIATE_SECRET_KEY) {
      console.error("❌ BACKEND: No Stripe secret key configured");
      throw new ConvexError("Stripe secret key not configured");
    }

    console.log("🔑 BACKEND: Stripe secret key configured");

    try {
      console.log("🌐 BACKEND: Making request to Stripe OAuth token endpoint");

      // Exchange authorization code for tokens
      const response = await fetch("https://api.stripe.com/v1/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Bearer ${STRIPE_AFFILIATE_SECRET_KEY}`,
        },
        body: new URLSearchParams({
          code,
          grant_type: "authorization_code",
        }),
      });

      console.log("📡 BACKEND: Stripe API response status:", response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error("💥 BACKEND: Stripe OAuth error response:", {
          status: response.status,
          statusText: response.statusText,
          errorText,
        });
        throw new ConvexError(
          `Failed to exchange authorization code: ${response.status} ${errorText}`,
        );
      }

      const tokenData: StripeOAuthTokenResponse = await response.json();
      console.log("✅ BACKEND: Successfully received token data from Stripe:", {
        hasAccessToken: !!tokenData.access_token,
        hasRefreshToken: !!tokenData.refresh_token,
        stripeUserId: tokenData.stripe_user_id,
        livemode: tokenData.livemode,
        scope: tokenData.scope,
      });

      // Calculate token expiry times
      const now = Date.now();
      const tokenExpiresAt = now + 60 * 60 * 1000; // 1 hour from now
      const refreshTokenExpiresAt = now + 365 * 24 * 60 * 60 * 1000; // 1 year from now

      console.log("💾 BACKEND: Storing tokens in database");

      // Store tokens in database
      await ctx.runMutation(internal.stripeApp.storeOAuthTokens, {
        userId,
        appId,
        accountId: tokenData.stripe_user_id,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        stripePublishableKey: tokenData.stripe_publishable_key,
        livemode: tokenData.livemode,
        scope: tokenData.scope,
        tokenType: tokenData.token_type,
        tokenExpiresAt,
        refreshTokenExpiresAt,
      });

      console.log("🎉 BACKEND: OAuth exchange completed successfully");

      return {
        success: true,
        accountId: tokenData.stripe_user_id,
        livemode: tokenData.livemode,
      };
    } catch (error) {
      console.error("💥 BACKEND: OAuth exchange error:", {
        error,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Re-throw with more specific error message
      if (error instanceof ConvexError) {
        throw error;
      }

      throw new ConvexError(
        `Failed to exchange OAuth code: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Create a coupon in the connected Stripe account with product and duration options
 */
export const createCoupon = action({
  args: {
    appId: v.id("apps"),
    couponData: v.object({
      id: v.optional(v.string()), // Optional custom coupon ID
      name: v.string(), // Display name (required for affiliate coupons)
      percent_off: v.optional(v.number()), // Percentage discount (1-100)
      amount_off: v.optional(v.number()), // Fixed amount discount in cents
      currency: v.optional(v.string()), // Required if amount_off is used
      duration: v.string(), // "forever", "once", or "repeating"
      duration_in_months: v.optional(v.number()), // Required if duration is "repeating"
      max_redemptions: v.optional(v.number()), // Maximum number of times this coupon can be redeemed
      redeem_by: v.optional(v.number()), // Unix timestamp for expiration
      applies_to: v.optional(
        v.object({
          products: v.array(v.string()), // Array of product IDs this coupon applies to
        }),
      ), // Restrict coupon to specific products
    }),
  },
  handler: async (
    ctx,
    { appId, couponData },
  ): Promise<{
    success: boolean;
    coupon: StripeCoupon;
  }> => {
    console.log("🎫 BACKEND: Creating coupon", { appId, couponData });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Validate discount percentage
    if (
      couponData.percent_off &&
      (couponData.percent_off < 1 || couponData.percent_off > 100)
    ) {
      throw new ConvexError("Discount percentage must be between 1 and 100");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Create coupon using Stripe API with the access token
      const formData = new URLSearchParams();

      // Add basic coupon data
      Object.entries(couponData).forEach(([key, value]) => {
        if (value !== undefined && value !== null && key !== "applies_to") {
          formData.append(key, String(value));
        }
      });

      // Handle applies_to object for product restrictions
      if (couponData.applies_to && couponData.applies_to.products.length > 0) {
        couponData.applies_to.products.forEach((productId) => {
          formData.append("applies_to[products][]", productId);
        });
      }

      const response: Response = await fetch(
        "https://api.stripe.com/v1/coupons",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("💥 BACKEND: Stripe coupon creation error:", errorText);
        throw new ConvexError(
          `Failed to create coupon: ${response.status} ${errorText}`,
        );
      }

      const coupon: StripeCoupon = await response.json();
      console.log("✅ BACKEND: Coupon created successfully:", coupon);

      return {
        success: true,
        coupon,
      };
    } catch (error) {
      console.error("💥 BACKEND: Coupon creation error:", error);
      throw new ConvexError(
        `Failed to create coupon: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * List all coupons in the connected Stripe account
 */
export const listCoupons = action({
  args: {
    appId: v.id("apps"),
    limit: v.optional(v.number()), // Number of coupons to return (default 10, max 100)
    starting_after: v.optional(v.string()), // Cursor for pagination
    ending_before: v.optional(v.string()), // Cursor for pagination
  },
  handler: async (
    ctx,
    { appId, limit = 10, starting_after, ending_before },
  ): Promise<{
    success: boolean;
    coupons: StripeCoupon[];
    has_more: boolean;
  }> => {
    console.log("📋 BACKEND: Listing coupons", { appId, limit });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Build query parameters
      const params = new URLSearchParams({
        limit: limit.toString(),
      });

      if (starting_after) params.append("starting_after", starting_after);
      if (ending_before) params.append("ending_before", ending_before);

      // List coupons using Stripe API with the access token
      const response: Response = await fetch(
        `https://api.stripe.com/v1/coupons?${params}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("💥 BACKEND: Stripe coupon listing error:", errorText);
        throw new ConvexError(
          `Failed to list coupons: ${response.status} ${errorText}`,
        );
      }

      const coupons: StripeListResponse<StripeCoupon> = await response.json();
      console.log("✅ BACKEND: Coupons listed successfully:", {
        count: coupons.data?.length,
      });

      return {
        success: true,
        coupons: coupons.data,
        has_more: coupons.has_more,
      };
    } catch (error) {
      console.error("💥 BACKEND: Coupon listing error:", error);
      throw new ConvexError(
        `Failed to list coupons: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Get a specific coupon by ID
 */
export const getCoupon = action({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
  },
  handler: async (
    ctx,
    { appId, couponId },
  ): Promise<{
    success: boolean;
    coupon: StripeCoupon;
  }> => {
    console.log("🔍 BACKEND: Getting coupon", { appId, couponId });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Get coupon using Stripe API with the access token
      const response: Response = await fetch(
        `https://api.stripe.com/v1/coupons/${encodeURIComponent(couponId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("💥 BACKEND: Stripe coupon retrieval error:", errorText);
        throw new ConvexError(
          `Failed to get coupon: ${response.status} ${errorText}`,
        );
      }

      const coupon: StripeCoupon = await response.json();
      console.log("✅ BACKEND: Coupon retrieved successfully:", coupon);

      return {
        success: true,
        coupon,
      };
    } catch (error) {
      console.error("💥 BACKEND: Coupon retrieval error:", error);
      throw new ConvexError(
        `Failed to get coupon: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Delete a coupon
 */
export const deleteCoupon = action({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
  },
  handler: async (
    ctx,
    { appId, couponId },
  ): Promise<{
    success: boolean;
    deleted: boolean;
    id: string;
  }> => {
    console.log("🗑️ BACKEND: Deleting coupon", { appId, couponId });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Delete coupon using Stripe API with the access token
      const response: Response = await fetch(
        `https://api.stripe.com/v1/coupons/${encodeURIComponent(couponId)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("💥 BACKEND: Stripe coupon deletion error:", errorText);
        throw new ConvexError(
          `Failed to delete coupon: ${response.status} ${errorText}`,
        );
      }

      const result: { deleted: boolean; id: string } = await response.json();
      console.log("✅ BACKEND: Coupon deleted successfully:", result);

      return {
        success: true,
        deleted: result.deleted,
        id: result.id,
      };
    } catch (error) {
      console.error("💥 BACKEND: Coupon deletion error:", error);
      throw new ConvexError(
        `Failed to delete coupon: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Internal action to refresh access token using refresh token
 */
export const refreshAccessToken = internalAction({
  args: {
    userId: v.id("users"),
    appId: v.id("apps"),
  },
  handler: async (
    ctx,
    { userId, appId },
  ): Promise<{ success: boolean; accountId: string }> => {
    if (!STRIPE_AFFILIATE_SECRET_KEY) {
      throw new ConvexError("Stripe secret key not configured");
    }

    // Get current account info
    const account = await ctx.runQuery(internal.stripeApp.getAffiliateAccount, {
      userId,
      appId,
    });
    if (!account) {
      throw new ConvexError("No Stripe affiliate account found");
    }

    try {
      // Exchange refresh token for new access token
      const response: Response = await fetch(
        "https://api.stripe.com/v1/oauth/token",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Bearer ${STRIPE_AFFILIATE_SECRET_KEY}`,
          },
          body: new URLSearchParams({
            refresh_token: account.refreshToken,
            grant_type: "refresh_token",
          }),
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Stripe token refresh error:", errorText);
        throw new ConvexError("Failed to refresh access token");
      }

      const tokenData: StripeOAuthTokenResponse = await response.json();

      // Calculate new token expiry times
      const now = Date.now();
      const tokenExpiresAt = now + 60 * 60 * 1000; // 1 hour from now
      const refreshTokenExpiresAt = now + 365 * 24 * 60 * 60 * 1000; // 1 year from now

      // Update tokens in database
      await ctx.runMutation(internal.stripeApp.updateOAuthTokens, {
        userId,
        appId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        stripePublishableKey: tokenData.stripe_publishable_key,
        tokenExpiresAt,
        refreshTokenExpiresAt,
      });

      return {
        success: true,
        accountId: tokenData.stripe_user_id,
      };
    } catch (error) {
      console.error("Token refresh error:", error);
      throw new ConvexError("Failed to refresh access token");
    }
  },
});

/**
 * Public action to refresh user's own access token
 */
export const refreshMyAccessToken = action({
  args: {
    appId: v.id("apps"),
  },
  handler: async (
    ctx,
    { appId },
  ): Promise<{ success: boolean; accountId: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.runAction(internal.stripeApp.refreshAccessToken, {
      userId,
      appId,
    });
  },
});

/**
 * Get user's Stripe affiliate account info
 */
export const getUserAffiliateAccount = query({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, { appId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const account = await ctx.db
      .query("stripeAffiliateAccounts")
      .withIndex("byUserAndApp", (q) =>
        q.eq("userId", userId).eq("appId", appId),
      )
      .first();

    if (!account) {
      return null;
    }

    // Don't return sensitive tokens to the frontend
    return {
      accountId: account.accountId,
      livemode: account.livemode,
      scope: account.scope,
      hasValidTokens: true,
    };
  },
});

/**
 * Get valid access token for API calls (refreshes if needed)
 */
export const getValidAccessToken = internalAction({
  args: {
    userId: v.id("users"),
    appId: v.id("apps"),
  },
  handler: async (
    ctx,
    { userId, appId },
  ): Promise<{ success: boolean; accessToken?: string }> => {
    const account = await ctx.runQuery(internal.stripeApp.getAffiliateAccount, {
      userId,
      appId,
    });
    if (!account) {
      throw new ConvexError("No Stripe affiliate account found");
    }

    // Check if access token is expired (with 5 minute buffer)
    const now = Date.now();
    const buffer = 5 * 60 * 1000; // 5 minutes

    if (account.tokenExpiresAt && now + buffer >= account.tokenExpiresAt) {
      // Token is expired or about to expire, refresh it
      await ctx.runAction(internal.stripeApp.refreshAccessToken, {
        userId,
        appId,
      });

      // Get updated account info
      const updatedAccount = await ctx.runQuery(
        internal.stripeApp.getAffiliateAccount,
        { userId, appId },
      );
      return {
        success: true,
        accessToken: updatedAccount?.accessToken,
      };
    }

    return {
      success: true,
      accessToken: account.accessToken,
    };
  },
});

/**
 * Get valid access token for an app by finding any founder with a valid token
 */
export const getValidAccessTokenForApp = internalAction({
  args: {
    appId: v.id("apps"),
  },
  handler: async (
    ctx,
    { appId },
  ): Promise<{ success: boolean; accessToken?: string }> => {
    // Get all founders of this app
    const appFounders = await ctx.runQuery(internal.stripeApp.getAppFounders, {
      appId,
    });

    if (!appFounders || appFounders.length === 0) {
      console.error(`No founders found for app ${appId}`);
      return { success: false };
    }

    // Try each founder until we find one with a valid Stripe account
    for (const founder of appFounders) {
      try {
        const tokenResult = await ctx.runAction(
          internal.stripeApp.getValidAccessToken,
          {
            userId: founder.userId,
            appId,
          },
        );

        if (tokenResult.success && tokenResult.accessToken) {
          return tokenResult;
        }
      } catch (error) {
        console.log(
          `Founder ${founder.userId} doesn't have valid Stripe account, trying next...`,
        );
        continue;
      }
    }

    console.error(
      `No founders with valid Stripe accounts found for app ${appId}`,
    );
    return { success: false };
  },
});

/**
 * Internal mutation to store OAuth tokens
 */
export const storeOAuthTokens = internalMutation({
  args: {
    userId: v.id("users"),
    appId: v.id("apps"),
    accountId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    stripePublishableKey: v.string(),
    livemode: v.boolean(),
    scope: v.string(),
    tokenType: v.string(),
    tokenExpiresAt: v.number(),
    refreshTokenExpiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    // Check if account already exists
    const existingAccount = await ctx.db
      .query("stripeAffiliateAccounts")
      .withIndex("byUserAndApp", (q) =>
        q.eq("userId", args.userId).eq("appId", args.appId),
      )
      .first();

    if (existingAccount) {
      // Update existing account
      await ctx.db.patch(existingAccount._id, {
        accountId: args.accountId,
        accessToken: args.accessToken,
        refreshToken: args.refreshToken,
        stripePublishableKey: args.stripePublishableKey,
        livemode: args.livemode,
        scope: args.scope,
        tokenType: args.tokenType,
        tokenExpiresAt: args.tokenExpiresAt,
        refreshTokenExpiresAt: args.refreshTokenExpiresAt,
      });
    } else {
      // Create new account
      await ctx.db.insert("stripeAffiliateAccounts", args);
    }
  },
});

/**
 * Internal mutation to update OAuth tokens
 */
export const updateOAuthTokens = internalMutation({
  args: {
    userId: v.id("users"),
    appId: v.id("apps"),
    accessToken: v.string(),
    refreshToken: v.string(),
    stripePublishableKey: v.string(),
    tokenExpiresAt: v.number(),
    refreshTokenExpiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const account = await ctx.db
      .query("stripeAffiliateAccounts")
      .withIndex("byUserAndApp", (q) =>
        q.eq("userId", args.userId).eq("appId", args.appId),
      )
      .first();

    if (!account) {
      throw new ConvexError("Stripe affiliate account not found");
    }

    await ctx.db.patch(account._id, {
      accessToken: args.accessToken,
      refreshToken: args.refreshToken,
      stripePublishableKey: args.stripePublishableKey,
      tokenExpiresAt: args.tokenExpiresAt,
      refreshTokenExpiresAt: args.refreshTokenExpiresAt,
    });
  },
});

/**
 * Internal query to get affiliate account
 */
export const getAffiliateAccount = internalQuery({
  args: {
    userId: v.id("users"),
    appId: v.id("apps"),
  },
  handler: async (ctx, { userId, appId }) => {
    return await ctx.db
      .query("stripeAffiliateAccounts")
      .withIndex("byUserAndApp", (q) =>
        q.eq("userId", userId).eq("appId", appId),
      )
      .first();
  },
});

/**
 * Save campaign coupon configuration and create main coupon in Stripe
 */
export const saveCampaignCouponConfig = action({
  args: {
    campaignId: v.id("campaigns"),
    appId: v.id("apps"),
    config: v.object({
      isEnabled: v.boolean(),
      discountType: v.union(v.literal("percentage"), v.literal("fixed")),
      discountValue: v.number(),
      currency: v.optional(v.string()),
      maxRedemptions: v.optional(v.number()),
      productIds: v.optional(v.array(v.string())),
      affiliateCommissionPercentage: v.number(),
      couponSuffix: v.optional(v.string()),
    }),
  },
  handler: async (
    ctx,
    { campaignId, appId, config },
  ): Promise<{
    success: boolean;
    isNewConfig: boolean;
    stripeCouponId?: string;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if configuration already exists
    const existingConfig = await ctx.runQuery(
      internal.stripeApp.getCampaignConfig,
      {
        campaignId,
      },
    );

    // If config exists and there are active contracts, prevent editing
    if (existingConfig) {
      const hasActiveContracts: boolean = await ctx.runQuery(
        internal.stripeApp.checkCampaignHasActiveContracts,
        { campaignId },
      );

      if (hasActiveContracts) {
        throw new ConvexError(
          "Cannot edit existing configuration while campaign has active contracts. Please wait until the campaign ends or contact support.",
        );
      }
    }

    // Validate configuration
    if (
      config.discountType === "percentage" &&
      (config.discountValue < 1 || config.discountValue > 100)
    ) {
      throw new ConvexError("Percentage discount must be between 1 and 100");
    }
    if (config.discountType === "fixed" && !config.currency) {
      throw new ConvexError("Currency is required for fixed amount discounts");
    }
    if (
      config.affiliateCommissionPercentage < 1 ||
      config.affiliateCommissionPercentage > 100
    ) {
      throw new ConvexError("Affiliate commission must be between 1 and 100");
    }

    let stripeCouponId: string | undefined;

    // If affiliate coupons are enabled, create or update the main coupon in Stripe
    if (config.isEnabled) {
      try {
        const campaign = await ctx.runQuery(
          internal.stripeApp.getCampaignInfo,
          {
            campaignId,
          },
        );

        if (!campaign) {
          throw new ConvexError("Campaign not found");
        }

        // Generate a unique coupon ID for this campaign
        const campaignSuffix = config.couponSuffix || "SAVE";
        const campaignId_short = campaignId.slice(-4);
        const mainCouponId = `CAMPAIGN-${campaignSuffix}-${campaignId_short}`;

        // Prepare coupon data for Stripe
        const couponData: {
          id: string;
          name: string;
          duration: string;
          percent_off?: number;
          amount_off?: number;
          currency?: string;
          applies_to?: { products: string[] };
        } = {
          id: mainCouponId,
          name: `${campaignId_short} - Affiliate Discount`,
          duration: "once", // Always one-time discount
        };

        // Set discount
        if (config.discountType === "percentage") {
          couponData.percent_off = config.discountValue;
        } else {
          couponData.amount_off = config.discountValue; // Already in cents from frontend
          couponData.currency = config.currency;
        }

        // Set product restrictions
        if (config.productIds && config.productIds.length > 0) {
          couponData.applies_to = {
            products: config.productIds,
          };
        }

        // Create coupon in Stripe
        const result: { success: boolean; coupon: StripeCoupon } =
          await ctx.runAction(internal.stripeApp.createCouponInStripe, {
            appId,
            couponData,
          });

        if (!result.success) {
          throw new ConvexError("Failed to create main coupon in Stripe");
        }

        stripeCouponId = result.coupon.id;
        console.log(
          "✅ Created main campaign coupon in Stripe:",
          stripeCouponId,
        );
      } catch (error) {
        console.error("💥 Failed to create main coupon in Stripe:", error);
        throw new ConvexError(
          `Failed to create main coupon in Stripe: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    await ctx.runMutation(internal.stripeApp.upsertCampaignCouponConfig, {
      campaignId,
      appId,
      config: {
        ...config,
        stripeCouponId,
      },
    });

    return {
      success: true,
      isNewConfig: !existingConfig,
      stripeCouponId,
    };
  },
});

/**
 * Get campaign coupon configuration
 */
export const getCampaignCouponConfig = query({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, { campaignId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    return await ctx.db
      .query("campaignCouponConfigs")
      .withIndex("byCampaign", (q) => q.eq("campaignId", campaignId))
      .first();
  },
});

/**
 * Check if campaign can be edited (no active contracts)
 */
export const checkCampaignEditability = action({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (
    ctx,
    { campaignId },
  ): Promise<{
    canEdit: boolean;
    hasActiveContracts: boolean;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    const hasActiveContracts: boolean = await ctx.runQuery(
      internal.stripeApp.checkCampaignHasActiveContracts,
      { campaignId },
    );

    return {
      canEdit: !hasActiveContracts,
      hasActiveContracts,
    };
  },
});

/**
 * Delete campaign coupon configuration
 */
export const deleteCampaignCouponConfig = action({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, { campaignId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Check if campaign has active contracts
    const hasActiveContracts = await ctx.runQuery(
      internal.stripeApp.checkCampaignHasActiveContracts,
      { campaignId },
    );

    if (hasActiveContracts) {
      throw new ConvexError(
        "Cannot delete configuration while campaign has active contracts. Please wait until the campaign ends or contact support.",
      );
    }

    // Find and delete the configuration
    const config = await ctx.runQuery(internal.stripeApp.getCampaignConfig, {
      campaignId,
    });

    if (!config) {
      throw new ConvexError("Configuration not found");
    }

    await ctx.runMutation(internal.stripeApp.deleteCampaignConfig, {
      configId: config._id,
    });

    return { success: true };
  },
});

/**
 * Internal action to create coupon in Stripe
 */
export const createCouponInStripe = internalAction({
  args: {
    appId: v.id("apps"),
    couponData: v.object({
      id: v.string(),
      name: v.string(),
      duration: v.string(),
      percent_off: v.optional(v.number()),
      amount_off: v.optional(v.number()),
      currency: v.optional(v.string()),
      max_redemptions: v.optional(v.number()),
      applies_to: v.optional(
        v.object({
          products: v.array(v.string()),
        }),
      ),
    }),
  },
  handler: async (
    ctx,
    { appId, couponData },
  ): Promise<{
    success: boolean;
    coupon: StripeCoupon;
  }> => {
    // Get valid access token for this app from any founder
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessTokenForApp, {
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Create coupon using Stripe API
      const formData = new URLSearchParams();

      // Add basic coupon data
      Object.entries(couponData).forEach(([key, value]) => {
        if (value !== undefined && value !== null && key !== "applies_to") {
          formData.append(key, String(value));
        }
      });

      // Handle applies_to object for product restrictions
      if (couponData.applies_to && couponData.applies_to.products?.length > 0) {
        couponData.applies_to.products.forEach((productId: string) => {
          formData.append("applies_to[products][]", productId);
        });
      }

      const response: Response = await fetch(
        "https://api.stripe.com/v1/coupons",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error("💥 BACKEND: Stripe coupon creation error:", errorText);
        throw new ConvexError(
          `Failed to create coupon: ${response.status} ${errorText}`,
        );
      }

      const coupon: StripeCoupon = await response.json();
      console.log("✅ BACKEND: Coupon created successfully:", coupon);

      return {
        success: true,
        coupon,
      };
    } catch (error) {
      console.error("💥 BACKEND: Coupon creation error:", error);
      throw new ConvexError(
        `Failed to create coupon: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Internal queries
 */
export const getCampaignConfig = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, { campaignId }) => {
    return await ctx.db
      .query("campaignCouponConfigs")
      .withIndex("byCampaign", (q) => q.eq("campaignId", campaignId))
      .first();
  },
});

export const getCampaignInfo = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, { campaignId }) => {
    return await ctx.db.get(campaignId);
  },
});

export const getCreatorInfo = internalQuery({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, { creatorId }) => {
    return await ctx.db.get(creatorId);
  },
});

export const getAppFounders = internalQuery({
  args: {
    appId: v.id("apps"),
  },
  handler: async (ctx, { appId }) => {
    return await ctx.db
      .query("appFounders")
      .withIndex("by_app", (q) => q.eq("appId", appId))
      .collect();
  },
});

export const getExistingCreatorPromotionCode = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
  },
  handler: async (ctx, { campaignId, creatorId }) => {
    return await ctx.db
      .query("creatorAffiliatePromotionCodes")
      .withIndex("byCampaignAndCreator", (q) =>
        q.eq("campaignId", campaignId).eq("creatorId", creatorId),
      )
      .first();
  },
});

export const checkCampaignHasActiveContracts = internalQuery({
  args: {
    campaignId: v.id("campaigns"),
  },
  handler: async (ctx, { campaignId }) => {
    const activeContracts = await ctx.db
      .query("creatorContracts")
      .withIndex("by_campaign", (q) => q.eq("campaignId", campaignId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    return activeContracts.length > 0;
  },
});

/**
 * Internal mutations
 */
export const upsertCampaignCouponConfig = internalMutation({
  args: {
    campaignId: v.id("campaigns"),
    appId: v.id("apps"),
    config: v.object({
      isEnabled: v.boolean(),
      discountType: v.union(v.literal("percentage"), v.literal("fixed")),
      discountValue: v.number(),
      currency: v.optional(v.string()),
      maxRedemptions: v.optional(v.number()),
      productIds: v.optional(v.array(v.string())),
      affiliateCommissionPercentage: v.number(),
      couponSuffix: v.optional(v.string()),
      stripeCouponId: v.optional(v.string()),
    }),
  },
  handler: async (ctx, { campaignId, appId, config }) => {
    const existing = await ctx.db
      .query("campaignCouponConfigs")
      .withIndex("byCampaign", (q) => q.eq("campaignId", campaignId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, config);
    } else {
      await ctx.db.insert("campaignCouponConfigs", {
        campaignId,
        appId,
        ...config,
      });
    }
  },
});

export const saveCreatorPromotionCode = internalMutation({
  args: {
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    stripeCouponId: v.string(),
    stripePromotionCodeId: v.string(),
    promotionCode: v.string(),
    maxRedemptions: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("creatorAffiliatePromotionCodes", {
      ...args,
      isActive: true,
      usageCount: 0,
    });
  },
});

export const deleteCampaignConfig = internalMutation({
  args: {
    configId: v.id("campaignCouponConfigs"),
  },
  handler: async (ctx, { configId }) => {
    await ctx.db.delete(configId);
  },
});

/**
 * Internal helper to automatically create promotion code when creator joins campaign
 */
export const autoCreateCreatorPromotionCodeOnJoin = internalAction({
  args: {
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    creatorName: v.string(),
  },
  handler: async (
    ctx,
    { campaignId, creatorId, creatorName },
  ): Promise<{
    success: boolean;
    promotionCode?: string;
    promotionCodeId?: string;
    alreadyExists?: boolean;
    reason?: string;
  }> => {
    try {
      // Get campaign info to determine app
      const campaign = await ctx.runQuery(internal.stripeApp.getCampaignInfo, {
        campaignId,
      });

      if (!campaign) {
        console.log(
          `Campaign ${campaignId} not found for auto promotion code creation`,
        );
        return { success: false, reason: "Campaign not found" };
      }

      // Get campaign coupon configuration
      const config = await ctx.runQuery(internal.stripeApp.getCampaignConfig, {
        campaignId,
      });

      if (!config || !config.isEnabled || !config.stripeCouponId) {
        console.log(
          `Campaign ${campaignId} does not have affiliate coupons enabled or no main coupon exists`,
        );
        return {
          success: false,
          reason: "Affiliate coupons not enabled or no main coupon",
        };
      }

      // Check if creator already has a promotion code for this campaign
      const existingPromotionCode = await ctx.runQuery(
        internal.stripeApp.getExistingCreatorPromotionCode,
        {
          campaignId,
          creatorId,
        },
      );

      if (existingPromotionCode) {
        console.log(
          `Creator ${creatorId} already has promotion code for campaign ${campaignId}`,
        );
        return {
          success: true,
          promotionCode: existingPromotionCode.promotionCode,
          alreadyExists: true,
        };
      }

      // Create the promotion code using the internal action
      const result: {
        success: boolean;
        promotionCode: string;
        promotionCodeId?: string;
        alreadyExists: boolean;
      } = await ctx.runAction(internal.stripeApp.createCreatorPromotionCode, {
        campaignId,
        creatorId,
        appId: campaign.appId,
        creatorName,
      });

      console.log(
        `Auto-created promotion code for creator ${creatorId} in campaign ${campaignId}:`,
        result,
      );
      return result;
    } catch (error) {
      console.error(
        `Failed to auto-create promotion code for creator ${creatorId} in campaign ${campaignId}:`,
        error,
      );
      return {
        success: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  },
});

/**
 * Backwards compatibility alias
 */
export const autoCreateCreatorCouponOnJoin =
  autoCreateCreatorPromotionCodeOnJoin;

/**
 * Internal action to create promotion code for a specific creator based on campaign configuration
 */
export const createCreatorPromotionCode = internalAction({
  args: {
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    creatorName: v.string(), // For generating unique promotion codes
  },
  handler: async (
    ctx,
    { campaignId, creatorId, appId, creatorName },
  ): Promise<{
    success: boolean;
    promotionCode: string;
    promotionCodeId?: string;
    alreadyExists: boolean;
  }> => {
    // Get campaign coupon configuration
    const config = await ctx.runQuery(internal.stripeApp.getCampaignConfig, {
      campaignId,
    });

    if (!config || !config.isEnabled || !config.stripeCouponId) {
      throw new ConvexError(
        "Affiliate coupons are not enabled for this campaign or main coupon doesn't exist",
      );
    }

    // Check if creator already has a promotion code for this campaign
    const existingPromotionCode = await ctx.runQuery(
      internal.stripeApp.getExistingCreatorPromotionCode,
      {
        campaignId,
        creatorId,
      },
    );

    if (existingPromotionCode) {
      return {
        success: true,
        promotionCode: existingPromotionCode.promotionCode,
        alreadyExists: true,
      };
    }

    // Generate unique promotion code
    const suffix = config.couponSuffix || "SAVE";
    const sanitizedName = creatorName
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase();

    const promotionCode = `${sanitizedName}-${suffix}`;

    // Create promotion code in Stripe
    const result: { success: boolean; promotionCode: StripePromotionCode } =
      await ctx.runAction(internal.stripeApp.createPromotionCodeInStripe, {
        appId,
        couponId: config.stripeCouponId,
        promotionCode,
        maxRedemptions: config.maxRedemptions,
      });

    if (!result.success) {
      throw new ConvexError("Failed to create promotion code in Stripe");
    }

    // Save promotion code record
    await ctx.runMutation(internal.stripeApp.saveCreatorPromotionCode, {
      campaignId,
      creatorId,
      appId,
      stripeCouponId: config.stripeCouponId,
      stripePromotionCodeId: result.promotionCode.id,
      promotionCode,
      maxRedemptions: config.maxRedemptions,
    });

    return {
      success: true,
      promotionCode,
      promotionCodeId: result.promotionCode.id,
      alreadyExists: false,
    };
  },
});

/**
 * Get coupon details including usage from Stripe (internal action)
 */
export const getCouponWithUsage = internalAction({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
  },
  handler: async (ctx, { appId, couponId }) => {
    // Get valid access token for this app from any founder
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessTokenForApp, {
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Get coupon details from Stripe
      const response: Response = await fetch(
        `https://api.stripe.com/v1/coupons/${encodeURIComponent(couponId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("Failed to get coupon details:", errorText);
        return null;
      }

      const coupon: StripeCoupon = await response.json();
      return coupon;
    } catch (error) {
      console.error("Error fetching coupon details:", error);
      return null;
    }
  },
});

/**
 * Get product details including prices from Stripe (internal action)
 */
export const getProductWithPrices = internalAction({
  args: {
    appId: v.id("apps"),
    productId: v.string(),
  },
  handler: async (ctx, { appId, productId }) => {
    // Get valid access token for this app from any founder
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessTokenForApp, {
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Get product details
      const productResponse: Response = await fetch(
        `https://api.stripe.com/v1/products/${encodeURIComponent(productId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!productResponse.ok) {
        console.error("Failed to get product details");
        return null;
      }

      const product = await productResponse.json();

      // Get prices for this product
      const pricesResponse: Response = await fetch(
        `https://api.stripe.com/v1/prices?product=${encodeURIComponent(productId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!pricesResponse.ok) {
        console.error(
          "Failed to get product prices",
          await pricesResponse.text(),
        );
        return { ...product, prices: [] };
      }

      const pricesData = await pricesResponse.json();
      return { ...product, prices: pricesData.data };
    } catch (error) {
      console.error("Error fetching product details:", error);
      return null;
    }
  },
});

/**
 * Public action wrapper for getCouponWithUsage
 */
export const getCouponWithUsagePublic = action({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
  },
  handler: async (ctx, { appId, couponId }): Promise<StripeCoupon | null> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.runAction(internal.stripeApp.getCouponWithUsage, {
      appId,
      couponId,
    });
  },
});

/**
 * Public action wrapper for getProductWithPrices
 */
export const getProductWithPricesPublic = action({
  args: {
    appId: v.id("apps"),
    productId: v.string(),
  },
  handler: async (
    ctx,
    { appId, productId },
  ): Promise<StripeProductWithPrices | null> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.runAction(internal.stripeApp.getProductWithPrices, {
      appId,
      productId,
    });
  },
});

/**
 * Get promotion code usage with actual purchase amounts for earnings calculation
 */
export const getPromotionCodeEarnings = internalAction({
  args: {
    appId: v.id("apps"),
    promotionCodeId: v.string(),
    affiliateCommissionPercentage: v.number(),
  },
  handler: async (
    ctx,
    { appId, promotionCodeId, affiliateCommissionPercentage },
  ) => {
    console.log("🔍 EARNINGS DEBUG: Starting getPromotionCodeEarnings", {
      appId,
      promotionCodeId,
      affiliateCommissionPercentage,
    });

    // Get valid access token for this app from any founder
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessTokenForApp, {
        appId,
      });

    console.log("🔑 EARNINGS DEBUG: Access token result", {
      success: tokenResult.success,
      hasToken: !!tokenResult.accessToken,
    });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      console.log("📋 EARNINGS DEBUG: Fetching promotion code details...", {
        url: `https://api.stripe.com/v1/promotion_codes/${encodeURIComponent(promotionCodeId)}`,
      });

      // First get the promotion code details to get usage count
      const promoCodeResponse = await fetch(
        `https://api.stripe.com/v1/promotion_codes/${encodeURIComponent(promotionCodeId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!promoCodeResponse.ok) {
        const errorText = await promoCodeResponse.text();
        console.error("❌ EARNINGS DEBUG: Failed to get promotion code:", {
          status: promoCodeResponse.status,
          statusText: promoCodeResponse.statusText,
          errorText,
        });
        return {
          totalEarnings: 0,
          usageCount: 0,
          transactions: [],
        };
      }

      const promoCodeData: StripePromotionCode = await promoCodeResponse.json();
      const actualUsageCount = promoCodeData.times_redeemed;

      console.log("📊 EARNINGS DEBUG: Promotion code data", {
        id: promoCodeData.id,
        code: promoCodeData.code,
        timesRedeemed: actualUsageCount,
        maxRedemptions: promoCodeData.max_redemptions,
        active: promoCodeData.active,
        couponId: promoCodeData.coupon?.id,
      });

      if (actualUsageCount === 0) {
        console.log("⚠️ EARNINGS DEBUG: No redemptions found, returning early");
        return {
          totalEarnings: 0,
          usageCount: 0,
          transactions: [],
        };
      }

      // Use Stripe's checkout sessions endpoint with proper pagination to find all sessions
      console.log(
        "🛒 EARNINGS DEBUG: Fetching checkout sessions with pagination...",
      );

      let allSessions: StripeCheckoutSession[] = [];
      let hasMore = true;
      let startingAfter: string | null = null;

      while (hasMore) {
        const params = new URLSearchParams({
          limit: "100",
        });

        // Add expand parameters correctly for arrays
        params.append("expand[]", "data.total_details.breakdown");

        if (startingAfter) {
          params.append("starting_after", startingAfter);
        }

        console.log("📄 EARNINGS DEBUG: Fetching session page", {
          startingAfter,
          paramsString: params.toString(),
        });

        const sessionsResponse = await fetch(
          `https://api.stripe.com/v1/checkout/sessions?${params}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${tokenResult.accessToken}`,
            },
          },
        );

        if (!sessionsResponse.ok) {
          const errorText = await sessionsResponse.text();
          console.error("❌ EARNINGS DEBUG: Failed to get checkout sessions:", {
            status: sessionsResponse.status,
            statusText: sessionsResponse.statusText,
            errorText,
          });
          break;
        }

        const sessionsData = await sessionsResponse.json();
        console.log("📦 EARNINGS DEBUG: Checkout sessions page data", {
          totalSessions: sessionsData.data?.length || 0,
          hasMore: sessionsData.has_more,
          currentPage: allSessions.length / 100 + 1,
        });

        allSessions = allSessions.concat(sessionsData.data || []);
        hasMore = sessionsData.has_more;

        if (hasMore && sessionsData.data && sessionsData.data.length > 0) {
          startingAfter = sessionsData.data[sessionsData.data.length - 1].id;
        }
      }

      console.log("📊 EARNINGS DEBUG: All sessions fetched", {
        totalSessionsFetched: allSessions.length,
      });

      // Filter sessions that used our promotion code and are completed
      console.log("🔍 EARNINGS DEBUG: Filtering sessions for promotion code", {
        targetPromotionCodeId: promotionCodeId,
        totalSessionsToCheck: allSessions.length,
      });

      const relevantSessions = allSessions.filter(
        (session: StripeCheckoutSession) => {
          console.log("🔎 EARNINGS DEBUG: Checking session", {
            sessionId: session.id,
            status: session.status,
            hasDiscounts: !!session.discounts?.length,
            discountCount: session.discounts?.length || 0,
            topLevelDiscounts: session.discounts?.map((discount) => ({
              hasCoupon: !!discount.coupon,
              hasPromotionCode: !!discount.promotion_code,
              promotionCodeId: discount.promotion_code,
              couponId: discount.coupon,
            })),
            // Also check the nested structure in case both exist
            hasBreakdown: !!session.total_details?.breakdown,
            hasNestedDiscount: !!session.total_details?.breakdown?.discount,
            nestedDiscountStructure: session.total_details?.breakdown?.discount
              ? {
                  hasPromotionCode:
                    !!session.total_details.breakdown.discount.promotion_code,
                  promotionCodeId:
                    session.total_details.breakdown.discount.promotion_code?.id,
                  promotionCodeObject:
                    session.total_details.breakdown.discount.promotion_code,
                }
              : null,
          });

          // Check if the session is completed
          if (session.status !== "complete") {
            console.log("❌ EARNINGS DEBUG: Session not complete", {
              sessionId: session.id,
              status: session.status,
            });
            return false;
          }

          // Check if session has our promotion code in the top-level discounts array (primary method)
          const hasMatchingPromoCode = session.discounts?.some(
            (discount) => discount.promotion_code === promotionCodeId,
          );

          // Also check the nested structure as fallback
          const hasMatchingPromoCodeNested =
            session.total_details &&
            session.total_details.breakdown &&
            session.total_details.breakdown.discount &&
            session.total_details.breakdown.discount.promotion_code &&
            session.total_details.breakdown.discount.promotion_code.id ===
              promotionCodeId;

          const finalMatch = hasMatchingPromoCode || hasMatchingPromoCodeNested;

          console.log("✅ EARNINGS DEBUG: Session filter result", {
            sessionId: session.id,
            hasMatchingPromoCode,
            hasMatchingPromoCodeNested,
            finalMatch,
            topLevelPromotionCodes: session.discounts?.map(
              (d) => d.promotion_code,
            ),
            nestedPromotionCodeId:
              session.total_details?.breakdown?.discount?.promotion_code?.id,
            expectedPromotionCode: promotionCodeId,
          });

          return finalMatch;
        },
      );

      console.log("📋 EARNINGS DEBUG: Filtered sessions result", {
        relevantSessionsCount: relevantSessions.length,
        relevantSessionIds: relevantSessions.map((s) => s.id),
      });

      let totalEarnings = 0;
      const transactions = [];

      console.log("💰 EARNINGS DEBUG: Processing relevant sessions", {
        sessionCount: relevantSessions.length,
        commissionPercentage: affiliateCommissionPercentage,
      });

      for (const session of relevantSessions) {
        console.log("🧮 EARNINGS DEBUG: Processing session", {
          sessionId: session.id,
          amount_total: session.amount_total,
          currency: session.currency,
          status: session.status,
          customer_email: session.customer_details?.email,
        });

        // Get the final amount after all discounts and taxes
        const finalAmount = session.amount_total / 100; // Convert from cents to dollars
        const earnings = finalAmount * (affiliateCommissionPercentage / 100);

        console.log("💵 EARNINGS DEBUG: Earnings calculation", {
          sessionId: session.id,
          finalAmountCents: session.amount_total,
          finalAmountDollars: finalAmount,
          commissionPercentage: affiliateCommissionPercentage,
          calculatedEarnings: earnings,
        });

        totalEarnings += earnings;
        transactions.push({
          chargeId: session.payment_intent || session.id, // Use payment intent ID or session ID
          amount: finalAmount,
          earnings,
          currency: session.currency,
          createdAt: session.created * 1000, // Convert to milliseconds
          customerEmail: session.customer_details?.email,
          description: session.metadata?.description || "Purchase",
        });
      }

      console.log("📊 EARNINGS DEBUG: Checkout sessions summary", {
        totalEarnings,
        transactionCount: transactions.length,
        expectedUsageCount: actualUsageCount,
      });

      // If we didn't find enough transactions through checkout sessions,
      // try Stripe's Search API as a fallback (if the usage count is higher than what we found)
      if (transactions.length < actualUsageCount && actualUsageCount > 0) {
        console.log("🔍 EARNINGS DEBUG: Activating Search API fallback", {
          foundTransactions: transactions.length,
          expectedCount: actualUsageCount,
          deficit: actualUsageCount - transactions.length,
        });

        try {
          // Use Stripe's Search API to find charges with metadata containing the promotion code
          const searchQuery = `metadata['promotion_code']:'${promotionCodeId}' AND status:'succeeded'`;
          console.log("🔎 EARNINGS DEBUG: Search API query", {
            query: searchQuery,
            url: `https://api.stripe.com/v1/charges/search?query=${encodeURIComponent(searchQuery)}&limit=100`,
          });

          const searchResponse = await fetch(
            `https://api.stripe.com/v1/charges/search?query=${encodeURIComponent(searchQuery)}&limit=100`,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${tokenResult.accessToken}`,
              },
            },
          );

          if (searchResponse.ok) {
            const searchData = await searchResponse.json();
            console.log("🔍 EARNINGS DEBUG: Search API results", {
              totalCharges: searchData.data?.length || 0,
              hasMore: searchData.has_more,
              firstFewCharges: searchData.data
                ?.slice(0, 3)
                .map(
                  (c: {
                    id: string;
                    amount: number;
                    currency: string;
                    status: string;
                    metadata: Record<string, string>;
                  }) => ({
                    id: c.id,
                    amount: c.amount,
                    currency: c.currency,
                    status: c.status,
                    metadata: c.metadata,
                  }),
                ),
            });

            // Add any additional charges found through search that weren't captured by checkout sessions
            for (const charge of searchData.data as StripeCharge[]) {
              // Avoid duplicates by checking if we already have this charge
              const alreadyExists = transactions.some(
                (t) => t.chargeId === charge.id,
              );

              console.log("⚖️ EARNINGS DEBUG: Processing search charge", {
                chargeId: charge.id,
                amount: charge.amount,
                currency: charge.currency,
                alreadyExists,
                metadata: charge.metadata,
              });

              if (!alreadyExists) {
                const finalAmount = charge.amount / 100; // Convert from cents to dollars
                const earnings =
                  finalAmount * (affiliateCommissionPercentage / 100);

                console.log("💰 EARNINGS DEBUG: Adding search charge", {
                  chargeId: charge.id,
                  finalAmountCents: charge.amount,
                  finalAmountDollars: finalAmount,
                  earnings,
                });

                totalEarnings += earnings;
                transactions.push({
                  chargeId: charge.id,
                  amount: finalAmount,
                  earnings,
                  currency: charge.currency,
                  createdAt: charge.created * 1000, // Convert to milliseconds
                  customerEmail:
                    charge.billing_details?.email || charge.receipt_email,
                  description: charge.description || "Purchase",
                });
              }
            }
          } else {
            const errorText = await searchResponse.text();
            console.error("❌ EARNINGS DEBUG: Search API failed", {
              status: searchResponse.status,
              statusText: searchResponse.statusText,
              errorText,
            });
          }
        } catch (searchError) {
          console.warn(
            "⚠️ EARNINGS DEBUG: Search API fallback failed:",
            searchError,
          );
          // Continue with the data we have from checkout sessions
        }
      }

      console.log("🎯 EARNINGS DEBUG: Final result", {
        totalEarnings,
        usageCount: actualUsageCount,
        transactionCount: transactions.length,
        transactionSummary: transactions.map((t) => ({
          chargeId: t.chargeId,
          amount: t.amount,
          earnings: t.earnings,
          currency: t.currency,
        })),
      });

      return {
        totalEarnings,
        usageCount: actualUsageCount,
        transactions,
      };
    } catch (error) {
      console.error("💥 EARNINGS DEBUG: Fatal error occurred:", error);
      return {
        totalEarnings: 0,
        usageCount: 0,
        transactions: [],
      };
    }
  },
});

/**
 * Public action wrapper for getPromotionCodeEarnings
 */
export const getPromotionCodeEarningsPublic = action({
  args: {
    appId: v.id("apps"),
    promotionCodeId: v.string(),
    affiliateCommissionPercentage: v.number(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    totalEarnings: number;
    usageCount: number;
    transactions: Array<{
      chargeId: string;
      amount: number;
      earnings: number;
      currency: string;
      createdAt: number;
      customerEmail?: string;
      description?: string;
    }>;
  }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    return await ctx.runAction(
      internal.stripeApp.getPromotionCodeEarnings,
      args,
    );
  },
});

/**
 * Get creator's affiliate promotion codes for display on dashboard
 */
export const getCreatorAffiliatePromotionCodes = query({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, { creatorId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    // Verify this creator belongs to the current user
    const creator = await ctx.db.get(creatorId);
    if (!creator || creator.userId !== userId) {
      return [];
    }

    const promotionCodes = await ctx.db
      .query("creatorAffiliatePromotionCodes")
      .withIndex("byCreator", (q) => q.eq("creatorId", creatorId))
      .collect();

    // Get campaign and app info for each promotion code
    const promotionCodesWithDetails = await Promise.all(
      promotionCodes.map(async (promoCode) => {
        const campaign = await ctx.db.get(promoCode.campaignId);
        const app = await ctx.db.get(promoCode.appId);
        const config = await ctx.db
          .query("campaignCouponConfigs")
          .withIndex("byCampaign", (q) =>
            q.eq("campaignId", promoCode.campaignId),
          )
          .first();

        return {
          ...promoCode,
          campaign: campaign
            ? {
                _id: campaign._id,
                name: campaign.name,
                status: campaign.status,
              }
            : null,
          app: app ? { _id: app._id, name: app.name } : null,
          config: config || null,
        };
      }),
    );

    return promotionCodesWithDetails.filter(
      (promoCode) => promoCode.campaign && promoCode.app,
    );
  },
});

/**
 * Get creator's affiliate promotion codes for display on dashboard
 */
export const getCreatorAffiliateCoupons = query({
  args: {
    creatorId: v.id("creators"),
  },
  handler: async (ctx, { creatorId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    // Verify this creator belongs to the current user
    const creator = await ctx.db.get(creatorId);
    if (!creator || creator.userId !== userId) {
      return [];
    }

    // Get promotion codes
    const promotionCodes = await ctx.db
      .query("creatorAffiliatePromotionCodes")
      .withIndex("byCreator", (q) => q.eq("creatorId", creatorId))
      .collect();

    // Convert promotion codes to coupon-like format for frontend compatibility
    const promotionCodesAsComponents = await Promise.all(
      promotionCodes.map(async (promoCode) => {
        const campaign = await ctx.db.get(promoCode.campaignId);
        const app = await ctx.db.get(promoCode.appId);
        const config = await ctx.db
          .query("campaignCouponConfigs")
          .withIndex("byCampaign", (q) =>
            q.eq("campaignId", promoCode.campaignId),
          )
          .first();

        return {
          _id: promoCode._id,
          appId: promoCode.appId,
          couponId: promoCode.stripeCouponId,
          couponCode: promoCode.promotionCode,
          campaign: campaign
            ? {
                _id: campaign._id,
                name: campaign.name,
                status: campaign.status,
              }
            : null,
          app: app ? { _id: app._id, name: app.name } : null,
          config: config || null,
          // Mark as promotion code system
          isPromotionCode: true,
          stripePromotionCodeId: promoCode.stripePromotionCodeId,
        };
      }),
    );

    return promotionCodesAsComponents.filter(
      (item) => item.campaign && item.app,
    );
  },
});

/**
 * Create a promotion code for the main campaign coupon
 */
export const createPromotionCode = action({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
    promotionCode: v.string(),
    maxRedemptions: v.optional(v.number()),
  },
  handler: async (
    ctx,
    { appId, couponId, promotionCode, maxRedemptions },
  ): Promise<{
    success: boolean;
    promotionCode: StripePromotionCode;
  }> => {
    console.log("🎟️ BACKEND: Creating promotion code", {
      appId,
      couponId,
      promotionCode,
    });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Create promotion code using Stripe API
      const formData = new URLSearchParams();
      formData.append("coupon", couponId);
      formData.append("code", promotionCode);

      if (maxRedemptions) {
        formData.append("max_redemptions", maxRedemptions.toString());
      }

      const response: Response = await fetch(
        "https://api.stripe.com/v1/promotion_codes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error(
          "💥 BACKEND: Stripe promotion code creation error:",
          errorText,
        );
        throw new ConvexError(
          `Failed to create promotion code: ${response.status} ${errorText}`,
        );
      }

      const promoCode: StripePromotionCode = await response.json();
      console.log(
        "✅ BACKEND: Promotion code created successfully:",
        promoCode,
      );

      return {
        success: true,
        promotionCode: promoCode,
      };
    } catch (error) {
      console.error("💥 BACKEND: Promotion code creation error:", error);
      throw new ConvexError(
        `Failed to create promotion code: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * Internal action to create promotion code in Stripe using app's access token
 */
export const createPromotionCodeInStripe = internalAction({
  args: {
    appId: v.id("apps"),
    couponId: v.string(),
    promotionCode: v.string(),
    maxRedemptions: v.optional(v.number()),
  },
  handler: async (
    ctx,
    { appId, couponId, promotionCode, maxRedemptions },
  ): Promise<{
    success: boolean;
    promotionCode: StripePromotionCode;
  }> => {
    // Get valid access token for this app from any founder
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessTokenForApp, {
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Create promotion code using Stripe API
      const formData = new URLSearchParams();
      formData.append("coupon", couponId);
      formData.append("code", promotionCode);

      if (maxRedemptions) {
        formData.append("max_redemptions", maxRedemptions.toString());
      }

      const response: Response = await fetch(
        "https://api.stripe.com/v1/promotion_codes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          "💥 BACKEND: Stripe promotion code creation error:",
          errorText,
        );
        throw new ConvexError(
          `Failed to create promotion code: ${response.status} ${errorText}`,
        );
      }

      const promoCode: StripePromotionCode = await response.json();
      console.log(
        "✅ BACKEND: Promotion code created successfully:",
        promoCode,
      );

      return {
        success: true,
        promotionCode: promoCode,
      };
    } catch (error) {
      console.error("💥 BACKEND: Promotion code creation error:", error);
      throw new ConvexError(
        `Failed to create promotion code: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

/**
 * List all products in the connected Stripe account
 */
export const listProducts = action({
  args: {
    appId: v.id("apps"),
    limit: v.optional(v.number()), // Number of products to return (default 10, max 100)
    starting_after: v.optional(v.string()), // Cursor for pagination
    ending_before: v.optional(v.string()), // Cursor for pagination
  },
  handler: async (
    ctx,
    { appId, limit = 100, starting_after, ending_before },
  ): Promise<{
    success: boolean;
    products: StripeProduct[];
    has_more: boolean;
  }> => {
    console.log("📦 BACKEND: Listing products", { appId, limit });

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new ConvexError("Unauthorized");
    }

    // Get valid access token for this app
    const tokenResult: { success: boolean; accessToken?: string } =
      await ctx.runAction(internal.stripeApp.getValidAccessToken, {
        userId,
        appId,
      });

    if (!tokenResult.success || !tokenResult.accessToken) {
      throw new ConvexError("Failed to get valid Stripe access token");
    }

    try {
      // Build query parameters
      const params = new URLSearchParams({
        limit: limit.toString(),
        active: "true", // Only get active products
      });

      if (starting_after) params.append("starting_after", starting_after);
      if (ending_before) params.append("ending_before", ending_before);

      // List products using Stripe API with the access token
      const response: Response = await fetch(
        `https://api.stripe.com/v1/products?${params}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${tokenResult.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const errorText: string = await response.text();
        console.error("💥 BACKEND: Stripe product listing error:", errorText);
        throw new ConvexError(
          `Failed to list products: ${response.status} ${errorText}`,
        );
      }

      const products: StripeListResponse<StripeProduct> = await response.json();
      console.log("✅ BACKEND: Products listed successfully:", {
        count: products.data?.length,
      });

      return {
        success: true,
        products: products.data,
        has_more: products.has_more,
      };
    } catch (error) {
      console.error("💥 BACKEND: Product listing error:", error);
      throw new ConvexError(
        `Failed to list products: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});

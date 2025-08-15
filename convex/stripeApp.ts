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
 * Create a coupon in the connected Stripe account
 */
export const createCoupon = action({
  args: {
    appId: v.id("apps"),
    couponData: v.object({
      id: v.optional(v.string()), // Optional custom coupon ID
      name: v.optional(v.string()), // Display name
      percent_off: v.optional(v.number()), // Percentage discount (1-100)
      amount_off: v.optional(v.number()), // Fixed amount discount in cents
      currency: v.optional(v.string()), // Required if amount_off is used
      duration: v.string(), // "forever", "once", or "repeating"
      duration_in_months: v.optional(v.number()), // Required if duration is "repeating"
      max_redemptions: v.optional(v.number()), // Maximum number of times this coupon can be redeemed
      redeem_by: v.optional(v.number()), // Unix timestamp for expiration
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
      Object.entries(couponData).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });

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

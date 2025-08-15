import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { api } from "~/convex/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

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

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/settings/affiliates",
)({
  component: AffiliatesSettings,
  beforeLoad: () => ({
    title: "Affiliates",
    headerTitle: "Affiliates",
    headerDescription: "Manage your affiliate system.",
  }),
});

export default function AffiliatesSettings() {
  const { toast } = useToast();
  const { appId } = useAccount();
  const [coupons, setCoupons] = useState<StripeCoupon[]>([]);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);
  const [isCreatingCoupon, setIsCreatingCoupon] = useState(false);

  // Convex actions
  const listCoupons = useAction(api.stripeApp.listCoupons);
  const createCoupon = useAction(api.stripeApp.createCoupon);
  const deleteCoupon = useAction(api.stripeApp.deleteCoupon);

  // Get current user data to access app information
  const { data: user } = useQuery({
    ...convexQuery(api.app.getCurrentUser, {}),
  });

  // Get current app details
  const currentApp = user?.appsList.find((app) => app._id === appId);

  // Check if user already has a connected Stripe account for this app
  const { data: affiliateAccount, isLoading } = useQuery({
    ...convexQuery(api.stripeApp.getUserAffiliateAccount, {
      appId: appId as Id<"apps">,
    }),
    enabled: !!appId,
  });

  // Check for success/error messages from OAuth redirect
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const success = urlParams.get("success");
    const error = urlParams.get("error");

    if (success === "stripe_connected") {
      toast({
        title: "Success!",
        description: "Stripe account connected successfully",
      });
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
      // Load coupons after successful connection
      loadCoupons();
    } else if (error) {
      toast({
        title: "Connection Failed",
        description: decodeURIComponent(error),
        variant: "destructive",
      });
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [toast]);

  // Load coupons when affiliate account is available
  useEffect(() => {
    if (affiliateAccount && appId) {
      loadCoupons();
    }
  }, [affiliateAccount, appId]);

  // Function to load coupons
  const loadCoupons = async () => {
    if (!appId) return;

    setIsLoadingCoupons(true);
    try {
      const result = await listCoupons({ appId: appId as Id<"apps"> });
      if (result.success) {
        setCoupons(result.coupons);
      }
    } catch (error) {
      console.error("Failed to load coupons:", error);
      toast({
        title: "Error",
        description: "Failed to load coupons",
        variant: "destructive",
      });
    } finally {
      setIsLoadingCoupons(false);
    }
  };

  // Function to create a test coupon
  const handleCreateTestCoupon = async () => {
    if (!appId) return;

    setIsCreatingCoupon(true);
    try {
      const result = await createCoupon({
        appId: appId as Id<"apps">,
        couponData: {
          percent_off: 20,
          duration: "forever",
          name: "Test 20% Off Coupon",
        },
      });

      if (result.success) {
        toast({
          title: "Success!",
          description: "Test coupon created successfully",
        });
        // Reload coupons
        loadCoupons();
      }
    } catch (error) {
      console.error("Failed to create coupon:", error);
      toast({
        title: "Error",
        description: "Failed to create coupon",
        variant: "destructive",
      });
    } finally {
      setIsCreatingCoupon(false);
    }
  };

  // Function to delete a coupon
  const handleDeleteCoupon = async (couponId: string) => {
    if (!appId) return;

    try {
      const result = await deleteCoupon({
        appId: appId as Id<"apps">,
        couponId,
      });

      if (result.success) {
        toast({
          title: "Success!",
          description: "Coupon deleted successfully",
        });
        // Reload coupons
        loadCoupons();
      }
    } catch (error) {
      console.error("Failed to delete coupon:", error);
      toast({
        title: "Error",
        description: "Failed to delete coupon",
        variant: "destructive",
      });
    }
  };

  // Show loading state if no app selected
  if (!appId || isLoading) {
    return (
      <div className="flex h-full w-full flex-col gap-6">
        <div className="flex w-full flex-col items-start rounded-lg border border-border bg-card p-6">
          <div className="flex items-center gap-2">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <span className="text-sm text-primary/60">
              {!appId
                ? "Select an app to manage affiliate settings..."
                : "Loading..."}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col gap-6">
      <div className="flex w-full flex-col items-start rounded-lg border border-border bg-card p-6">
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-lg font-medium">Stripe Account Connection</h3>
          {affiliateAccount && (
            <Badge
              variant={affiliateAccount.livemode ? "default" : "secondary"}
              className="flex items-center gap-1"
            >
              <CheckCircle className="h-3 w-3" />
              Connected {affiliateAccount.livemode ? "(Live)" : "(Test)"}
            </Badge>
          )}
        </div>

        {affiliateAccount ? (
          <div className="space-y-4 w-full">
            <p className="text-sm text-primary/60">
              Your Stripe account is connected to{" "}
              <strong>{currentApp?.name}</strong> and ready for affiliate
              features.
            </p>

            <div className="rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium text-green-900 dark:text-green-100">
                    Account Connected
                  </h4>
                  <div className="text-sm text-green-700 dark:text-green-300 mt-1 space-y-1">
                    <p>
                      <strong>Account ID:</strong> {affiliateAccount.accountId}
                    </p>
                    <p>
                      <strong>Mode:</strong>{" "}
                      {affiliateAccount.livemode ? "Live" : "Test"}
                    </p>
                    <p>
                      <strong>Scope:</strong> {affiliateAccount.scope}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <a
                href={`https://dashboard.stripe.com/${affiliateAccount.livemode ? "" : "test/"}dashboard`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Open Stripe Dashboard
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-4 w-full">
            <p className="text-sm text-primary/60">
              Connect your Stripe account to <strong>{currentApp?.name}</strong>{" "}
              to enable affiliate features like coupon codes and referral
              tracking for this app.
            </p>

            <div className="rounded-lg bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-800 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium text-yellow-900 dark:text-yellow-100">
                    Account Not Connected
                  </h4>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                    You need to connect your Stripe account to{" "}
                    <strong>{currentApp?.name}</strong> to access affiliate
                    features for this app.
                  </p>
                </div>
              </div>
            </div>

            <a
              href={`https://marketplace.stripe.com/oauth/v2/chnlink_61T53D5jRoDKTXjZg41BojZJZlfN7HHs/authorize?client_id=ca_SrO1kH6LsaiIrDmDuhNkWiO7EQwDsRnM&redirect_uri=${encodeURIComponent(window.location.origin + "/affiliates")}&state=${appId}`}
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Connect Stripe Account for {currentApp?.name || "this app"}
            </a>
          </div>
        )}

        {/* Coupon Management Section */}
        {affiliateAccount && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium">Coupon Management</h3>
              <div className="flex gap-2">
                <Button
                  onClick={loadCoupons}
                  disabled={isLoadingCoupons}
                  variant="outline"
                  size="sm"
                >
                  {isLoadingCoupons ? "Loading..." : "Refresh"}
                </Button>
                <Button
                  onClick={handleCreateTestCoupon}
                  disabled={isCreatingCoupon}
                  size="sm"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {isCreatingCoupon ? "Creating..." : "Create Test Coupon"}
                </Button>
              </div>
            </div>

            {/* Coupons List */}
            <div className="border rounded-lg">
              {isLoadingCoupons ? (
                <div className="p-6 text-center">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-2" />
                  <p className="text-sm text-gray-600">Loading coupons...</p>
                </div>
              ) : coupons.length > 0 ? (
                <div className="divide-y">
                  {coupons.map((coupon: StripeCoupon) => (
                    <div
                      key={coupon.id}
                      className="p-4 flex items-center justify-between"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <code className="text-sm bg-gray-100 px-2 py-1 rounded">
                            {coupon.id}
                          </code>
                          {coupon.name && (
                            <span className="text-sm font-medium">
                              {coupon.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          {coupon.percent_off && (
                            <span>{coupon.percent_off}% off</span>
                          )}
                          {coupon.amount_off && (
                            <span>
                              ${(coupon.amount_off / 100).toFixed(2)} off
                              {coupon.currency &&
                                ` (${coupon.currency.toUpperCase()})`}
                            </span>
                          )}
                          <span>Duration: {coupon.duration}</span>
                          {coupon.times_redeemed !== undefined && (
                            <span>Used: {coupon.times_redeemed} times</span>
                          )}
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDeleteCoupon(coupon.id)}
                        variant="outline"
                        size="sm"
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center">
                  <p className="text-gray-600 mb-2">No coupons found</p>
                  <p className="text-sm text-gray-500">
                    Create your first coupon to get started
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

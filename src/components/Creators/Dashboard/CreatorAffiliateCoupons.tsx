import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Copy, DollarSign, Gift, Info, TrendingUp, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { api } from "~/convex/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAction } from "convex/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

interface CreatorAffiliateCouponsProps {
  creatorId: Id<"creators">;
}

interface StripeProductWithPrices {
  id: string;
  name: string;
  prices: Array<{
    id: string;
    active: boolean;
    unit_amount: number;
    currency: string;
  }>;
}

interface Transaction {
  chargeId: string;
  amount: number;
  earnings: number;
  currency: string;
  createdAt: number;
  customerEmail?: string;
  description?: string;
}

interface CouponCardProps {
  coupon: {
    _id: string;
    appId: Id<"apps">;
    couponId: string;
    couponCode: string;
    isPromotionCode?: boolean;
    stripePromotionCodeId?: string;
    app?: { name: string } | null;
    config?: {
      discountType: "percentage" | "fixed";
      discountValue: number;
      affiliateCommissionPercentage: number;
      productIds?: string[];
      maxRedemptions?: number;
    } | null;
  };
}

function CouponCard({ coupon }: CouponCardProps) {
  const { toast } = useToast();
  // Sales tax slider state (frontend only)
  const [salesTaxRate, setSalesTaxRate] = useState(10);
  const getCouponWithUsage = useAction(api.stripeApp.getCouponWithUsagePublic);
  const getProductWithPrices = useAction(
    api.stripeApp.getProductWithPricesPublic,
  );
  const getPromotionCodeEarnings = useAction(
    api.stripeApp.getPromotionCodeEarningsPublic,
  );

  // Fetch live coupon data from Stripe
  const { data: liveData, isLoading: isLoadingLive } = useQuery({
    queryKey: ["coupon-live-data", coupon._id],
    queryFn: async () => {
      if (!coupon.config?.productIds?.length) {
        // If no specific products, just get coupon usage
        const couponData = await getCouponWithUsage({
          appId: coupon.appId,
          couponId: coupon.couponId,
        });
        return { coupon: couponData, products: [] };
      }

      // Get coupon data and product data in parallel
      const [couponData, ...productData] = await Promise.all([
        getCouponWithUsage({
          appId: coupon.appId,
          couponId: coupon.couponId,
        }),
        ...coupon.config.productIds.map((productId: string) =>
          getProductWithPrices({
            appId: coupon.appId,
            productId,
          }),
        ),
      ]);

      console.log("productData", productData);

      return {
        coupon: couponData,
        products: productData.filter(Boolean),
      };
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    enabled: !!coupon.appId && !!coupon.couponId,
  });

  // Fetch actual earnings data if this is a promotion code
  const { data: earningsData, isLoading: isLoadingEarnings } = useQuery({
    queryKey: ["promotion-code-earnings", coupon._id],
    queryFn: async () => {
      if (
        !coupon.isPromotionCode ||
        !coupon.stripePromotionCodeId ||
        !coupon.config?.affiliateCommissionPercentage
      ) {
        return null;
      }

      const earnings = await getPromotionCodeEarnings({
        appId: coupon.appId,
        promotionCodeId: coupon.stripePromotionCodeId,
        affiliateCommissionPercentage:
          coupon.config.affiliateCommissionPercentage,
      });

      return earnings;
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    enabled:
      !!coupon.isPromotionCode &&
      !!coupon.stripePromotionCodeId &&
      !!coupon.config?.affiliateCommissionPercentage,
  });

  const copyToClipboard = async (couponCode: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      toast({
        title: "Copied!",
        description: `Coupon code "${couponCode}" copied to clipboard`,
      });
    } catch (error) {
      console.error("Failed to copy:", error);
      toast({
        title: "Failed to copy",
        description: "Please try copying manually",
        variant: "destructive",
      });
    }
  };

  const discountText =
    coupon.config?.discountType === "percentage"
      ? `${coupon.config?.discountValue || 0}% off`
      : `$${((coupon.config?.discountValue || 0) / 100).toFixed(2)} off`;

  const usageCount =
    liveData?.coupon?.times_redeemed || earningsData?.usageCount || 0;
  const totalEarnings = earningsData?.totalEarnings || 0;

  return (
    <Card key={coupon._id} className="relative">
      <CardContent className="p-4">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-blue-600" />
            <p className="text-xs text-gray-500">
              {coupon.app?.name} Affiliate Code
            </p>
          </div>
          <div className="flex items-center gap-2">
            <code className="font-mono text-sm font-bold bg-blue-50 dark:bg-blue-950/20 px-2 py-1 rounded text-blue-700 dark:text-blue-300">
              {coupon.couponCode}
            </code>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(coupon.couponCode)}
              className="h-6 w-6 p-0"
            >
              <Copy className="h-3 w-3" />
            </Button>
            {(isLoadingLive || isLoadingEarnings) && (
              <div className="h-3 w-3 animate-spin rounded-full border border-gray-300 border-t-transparent" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <p className="text-xs text-green-600 font-medium">
              {discountText} • {coupon.config?.affiliateCommissionPercentage}%
              commission
            </p>
            {coupon.isPromotionCode && earningsData && (
              <div className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-1 rounded">
                Earned: ${totalEarnings.toFixed(2)}
              </div>
            )}
          </div>
        </div>

        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="absolute top-2 right-2 h-6 w-6 p-0"
            >
              <Info className="h-3 w-3" />
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Gift className="h-5 w-5" />
                Affiliate Coupon Details
              </DialogTitle>
              <DialogDescription>
                Everything you need to know about your {coupon.app?.name}{" "}
                affiliate coupon
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              {/* Earnings Section - Show prominently if we have earnings data */}
              {coupon.isPromotionCode && earningsData && totalEarnings > 0 && (
                <div className="bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-950/20 dark:to-green-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-4">
                  <h3 className="font-medium mb-2 flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-emerald-600" />
                    Your Affiliate Earnings
                  </h3>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                        ${totalEarnings.toFixed(2)}
                      </p>
                      <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                        From {usageCount} sale{usageCount !== 1 ? "s" : ""} •{" "}
                        {coupon.config?.affiliateCommissionPercentage}%
                        commission
                      </p>
                    </div>
                    <Badge
                      variant="secondary"
                      className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                    >
                      {usageCount} redemption{usageCount !== 1 ? "s" : ""}
                    </Badge>
                  </div>
                </div>
              )}

              {/* Coupon Code Section */}
              <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/20 dark:to-purple-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <h3 className="font-medium mb-2">Your Coupon Code</h3>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xl font-bold text-blue-700 dark:text-blue-300">
                      {coupon.couponCode}
                    </p>
                    <p className="text-sm text-green-600 dark:text-green-400 font-medium">
                      Gives customers {discountText}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => copyToClipboard(coupon.couponCode)}
                    className="flex items-center gap-2"
                  >
                    <Copy className="h-4 w-4" />
                    Copy Code
                  </Button>
                </div>
              </div>

              {/* How to Use Section */}
              <div>
                <h3 className="font-medium mb-2 flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  How to Use Your Coupon
                </h3>
                <div className="space-y-2 text-sm">
                  <p>
                    1. <strong>Share your code:</strong> Give your audience the
                    coupon code{" "}
                    <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">
                      {coupon.couponCode}
                    </code>
                  </p>
                  <p>
                    2. <strong>Direct them to checkout:</strong> Send them to{" "}
                    {coupon.app?.name}'s website to make a purchase
                  </p>
                  <p>
                    3. <strong>They save money:</strong> Your followers get{" "}
                    {discountText} on their purchase
                  </p>
                  <p>
                    4. <strong>You earn commission:</strong> You receive{" "}
                    {coupon.config?.affiliateCommissionPercentage}% of the final
                    price as commission
                  </p>
                </div>
              </div>

              {/* Earnings Breakdown */}
              <div>
                <h3 className="font-medium mb-2 flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Earnings Potential
                </h3>
                <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">
                        Commission Rate
                      </p>
                      <p className="text-lg font-bold text-green-600">
                        {coupon.config?.affiliateCommissionPercentage}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">
                        Customer Discount
                      </p>
                      <p className="text-lg font-bold text-blue-600">
                        {discountText}
                      </p>
                    </div>
                  </div>

                  {/* Tax Rate Slider */}
                  <div className="mb-4">
                    <Label className="text-sm font-medium">
                      Sales Tax Rate
                    </Label>
                    <div className="px-2 mt-2">
                      <Slider
                        value={[salesTaxRate]}
                        onValueChange={(value) => setSalesTaxRate(value[0])}
                        max={30}
                        min={0}
                        step={1}
                        className="w-full"
                      />
                    </div>
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>0%</span>
                      <span>30%</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      The final sales tax applied to purchases will depend on
                      each customer's location (e.g. 0% for US customers, up to
                      15% for UK customers). Use this slider to estimate how
                      different tax rates might affect your commission.
                    </p>
                  </div>

                  <div className="space-y-2 text-sm">
                    <h4 className="font-medium">Earnings Breakdown:</h4>
                    {isLoadingLive ? (
                      <div className="flex items-center justify-center py-4">
                        <div className="h-4 w-4 animate-spin rounded-full border border-gray-300 border-t-transparent" />
                        <span className="ml-2 text-gray-500">
                          Loading real pricing data...
                        </span>
                      </div>
                    ) : liveData?.products && liveData.products.length > 0 ? (
                      <div className="space-y-3">
                        {liveData.products
                          .slice(0, 3)
                          .map((product: StripeProductWithPrices | null) => {
                            if (!product) return null;

                            const price = product.prices?.find(
                              (p) => p.active,
                            )?.unit_amount;
                            if (!price) return null;

                            const basePrice = price / 100; // Convert from cents
                            const discountedPrice =
                              coupon.config?.discountType === "percentage"
                                ? basePrice *
                                  (1 -
                                    (coupon.config?.discountValue || 0) / 100)
                                : Math.max(
                                    0,
                                    basePrice -
                                      (coupon.config?.discountValue || 0) / 100,
                                  );

                            const priceWithTax =
                              discountedPrice * (1 - salesTaxRate / 100); // Dynamic tax reduction

                            const commissionRate =
                              (coupon.config?.affiliateCommissionPercentage ||
                                0) / 100;
                            const earnings = priceWithTax * commissionRate;

                            return (
                              <div
                                key={product.id}
                                className="bg-white dark:bg-gray-900 rounded p-3 space-y-1"
                              >
                                <div className="font-medium text-gray-700 dark:text-gray-300 text-sm">
                                  {product.name}
                                </div>
                                <div className="space-y-1 text-xs">
                                  <div>
                                    • Original price: ${basePrice.toFixed(2)}
                                  </div>
                                  <div>
                                    • After {discountText}: $
                                    {discountedPrice.toFixed(2)}
                                  </div>
                                  <div>
                                    • With {salesTaxRate}% sales tax: $
                                    {priceWithTax.toFixed(2)}
                                  </div>
                                  <div className="font-medium text-green-600 border-t pt-1 mt-2">
                                    • You earn: ${earnings.toFixed(2)} (
                                    {
                                      coupon.config
                                        ?.affiliateCommissionPercentage
                                    }
                                    % commission)
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        {liveData.products && liveData.products.length > 3 && (
                          <p className="text-xs text-gray-500">
                            Showing first 3 products. Coupon applies to{" "}
                            {liveData.products.length} product
                            {liveData.products.length !== 1 ? "s" : ""} total.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-gray-900 rounded p-3 space-y-1">
                        <div className="text-sm text-gray-600">
                          This coupon applies to all products. Commission rates
                          will vary based on actual product prices.
                        </div>
                        <div className="text-xs text-gray-500 mt-2">
                          You'll earn{" "}
                          {coupon.config?.affiliateCommissionPercentage}%
                          commission on the final price (after discount + tax).
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-gray-500">
                      * Tax rate set to {salesTaxRate}% for preview
                      calculations. Commission calculated on final price
                      including tax.
                    </p>
                  </div>
                </div>
              </div>

              {/* Usage Stats */}
              <div>
                <h3 className="font-medium mb-2 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Usage Statistics
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold">
                      {isLoadingLive || isLoadingEarnings ? "..." : usageCount}
                    </p>
                    <p className="text-sm text-gray-500">Times Used</p>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold">
                      {coupon.config?.maxRedemptions || "∞"}
                    </p>
                    <p className="text-sm text-gray-500">Max Uses</p>
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  * Usage data is fetched live from Stripe
                </p>
              </div>

              {/* Transaction History */}
              {coupon.isPromotionCode &&
                earningsData &&
                earningsData.transactions.length > 0 && (
                  <div>
                    <h3 className="font-medium mb-3 flex items-center gap-2">
                      <DollarSign className="h-4 w-4" />
                      Transaction History
                    </h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {earningsData.transactions.map(
                        (transaction: Transaction, index: number) => (
                          <div
                            key={transaction.chargeId || index}
                            className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg"
                          >
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium">
                                  Sale ${transaction.amount.toFixed(2)}
                                </p>
                                <Badge variant="outline" className="text-xs">
                                  {transaction.currency.toUpperCase()}
                                </Badge>
                              </div>
                              <p className="text-xs text-gray-500">
                                {new Date(
                                  transaction.createdAt,
                                ).toLocaleDateString()}{" "}
                                •
                                {transaction.customerEmail
                                  ? ` ${transaction.customerEmail}`
                                  : " Anonymous"}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-bold text-emerald-600">
                                +${transaction.earnings.toFixed(2)}
                              </p>
                              <p className="text-xs text-gray-500">Your cut</p>
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                )}

              {/* Tips Section */}
              <div className="bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
                <h3 className="font-medium mb-2 text-yellow-800 dark:text-yellow-200">
                  💡 Pro Tips for Success
                </h3>
                <ul className="text-sm space-y-1 text-yellow-700 dark:text-yellow-300">
                  <li>
                    • Share your code in video descriptions and social media
                    posts
                  </li>
                  <li>
                    • Mention the discount amount to attract more customers
                  </li>
                  <li>• Create content showing the product in action</li>
                  <li>
                    • Remind followers that they save money AND support you
                  </li>
                </ul>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

export default function CreatorAffiliateCoupons({
  creatorId,
}: CreatorAffiliateCouponsProps) {
  const { data: coupons = [], isLoading } = useQuery({
    ...convexQuery(api.stripeApp.getCreatorAffiliateCoupons, {
      creatorId,
    }),
    enabled: !!creatorId,
  });

  if (isLoading) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            Affiliate Coupons
          </CardTitle>
          <CardDescription>
            Loading your affiliate discount codes...
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (coupons.length === 0) {
    return null; // Don't show anything if no coupons
  }

  return (
    <div className="flex flex-wrap gap-3">
      {coupons.map((coupon: CouponCardProps["coupon"]) => (
        <CouponCard key={coupon._id} coupon={coupon} />
      ))}
    </div>
  );
}

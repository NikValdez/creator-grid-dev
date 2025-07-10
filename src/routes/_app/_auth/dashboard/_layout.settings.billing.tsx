import {
  AlertCircle,
  CheckCircle,
  CreditCard,
  ExternalLink,
  Globe,
  Loader2,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Elements } from "@stripe/react-stripe-js";
import { Label } from "@/components/ui/label";
import Stripe from "stripe";
import StripePaymentElement from "@/components/Settings/StripePaymentElement";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { countries } from "countries-list";
import { createFileRoute } from "@tanstack/react-router";
import getUnicodeFlagIcon from "country-flag-icons/unicode";
import { loadStripe } from "@stripe/stripe-js";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

// Stripe Connect supported countries based on official documentation
// https://docs.stripe.com/connect/cross-border-payouts
const STRIPE_CONNECT_COUNTRIES = [
  "AD",
  "AL",
  "AR",
  "AT",
  "AU",
  "AZ",
  "BA",
  "BE",
  "BG",
  "BH",
  "BO",
  "BR",
  "BW",
  "CA",
  "CH",
  "CL",
  "CO",
  "CR",
  "CY",
  "CZ",
  "DE",
  "DK",
  "DO",
  "EC",
  "EE",
  "EG",
  "ES",
  "FI",
  "FR",
  "GB",
  "GE",
  "GH",
  "GI",
  "GR",
  "GT",
  "GY",
  "HK",
  "HR",
  "HU",
  "ID",
  "IE",
  "IL",
  "IN",
  "IS",
  "IT",
  "JM",
  "JO",
  "JP",
  "KE",
  "KR",
  "KW",
  "KZ",
  "LI",
  "LK",
  "LT",
  "LU",
  "LV",
  "MA",
  "MC",
  "MD",
  "ME",
  "MG",
  "MK",
  "MN",
  "MO",
  "MU",
  "MX",
  "MY",
  "MZ",
  "NA",
  "NE",
  "NG",
  "NL",
  "NO",
  "NZ",
  "OM",
  "PA",
  "PE",
  "PH",
  "PK",
  "PL",
  "PT",
  "PY",
  "QA",
  "RO",
  "RS",
  "RW",
  "SA",
  "SE",
  "SG",
  "SI",
  "SK",
  "SM",
  "SV",
  "TH",
  "TN",
  "TR",
  "TT",
  "TW",
  "TZ",
  "UA",
  "AE",
  "US",
  "UY",
  "UZ",
  "VN",
  "ZA",
];

// Convert countries object to array, filter for Stripe supported countries, and sort by name
const stripeCountryOptions = Object.entries(countries)
  .filter(([code]) => STRIPE_CONNECT_COUNTRIES.includes(code))
  .map(([code, country]) => ({
    code,
    name: country.name,
    flag: getUnicodeFlagIcon(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/settings/billing",
)({
  component: BillingSettings,
  beforeLoad: () => ({
    title: "Billing",
    headerTitle: "Billing",
    headerDescription: "Manage payment methods and billing history.",
  }),
});

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

export default function BillingSettings() {
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const createStripeCustomer = useAction(api.stripe.createStripeCustomer);
  const getCustomerSessionClientSecret = useAction(
    api.stripe.getCustomerSessionClientSecret,
  );
  const getUserStripeConnectAccount = useAction(
    api.stripe.getUserStripeConnectAccount,
  );
  const createStripeConnectAccount = useAction(
    api.stripe.createStripeConnectAccount,
  );
  const { toast } = useToast();

  const [clientSecret, setClientSecret] = useState<string | undefined>(
    undefined,
  );
  const [connectAccount, setConnectAccount] = useState<Stripe.Account | null>(
    null,
  );
  const [connectAccountLoading, setConnectAccountLoading] = useState(false);
  const [connectAccountError, setConnectAccountError] = useState<string | null>(
    null,
  );
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string>("");

  const { creatorId } = useAccount();

  const isCreator = !!creatorId;

  // Ensure Stripe customer is created when component loads
  useEffect(() => {
    if (user?._id && !isCreator) {
      createStripeCustomer({})
        .then(() => {
          console.log("Stripe customer ensured");
        })
        .catch((error) => {
          console.warn("Could not create Stripe customer:", error);
        });
    }
  }, [user?._id, isCreator, createStripeCustomer]);

  // Load regular payment methods for non-creators
  useEffect(() => {
    if (user?._id && !isCreator) {
      console.log("Loading customer session client secret");
      getCustomerSessionClientSecret({ userId: user._id }).then((secret) => {
        setClientSecret(secret);
      });
    }
  }, [user?._id, isCreator]);

  // Load Stripe Connect account for creators
  useEffect(() => {
    if (isCreator) {
      setConnectAccountLoading(true);
      setConnectAccountError(null);

      getUserStripeConnectAccount({})
        .then((account) => {
          setConnectAccount(account);
        })
        .catch((error) => {
          console.error("Error fetching Stripe Connect account:", error);
          const errorMessage =
            error.message || "No Stripe Connect account found";
          setConnectAccountError(errorMessage);

          // Only show toast for unexpected errors, not for "account not found" cases
          if (
            !errorMessage.includes("not found") &&
            !errorMessage.includes("No Stripe Connect account")
          ) {
            toast({
              title: "Error",
              description:
                "Failed to load payment account information. Please try again.",
              variant: "destructive",
            });
          }
        })
        .finally(() => {
          setConnectAccountLoading(false);
        });
    }
  }, [isCreator, toast]);

  const handleCreateConnectAccount = async () => {
    if (!selectedCountry) {
      toast({
        title: "Country Required",
        description:
          "Please select your country before setting up your payment account.",
        variant: "destructive",
      });
      return;
    }

    setCreatingAccount(true);
    try {
      const accountLinkUrl = await createStripeConnectAccount({
        country: selectedCountry,
      });

      toast({
        title: "Redirecting to Stripe",
        description:
          "You'll be redirected to Stripe to set up your payment account.",
      });

      // Redirect to Stripe onboarding
      window.location.href = accountLinkUrl;
    } catch (error) {
      console.error("Error creating Stripe Connect account:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to create account";
      setConnectAccountError(errorMessage);

      toast({
        title: "Error",
        description: errorMessage.includes("already exists")
          ? "You already have a payment account. Please refresh the page."
          : "Failed to create payment account. Please try again.",
        variant: "destructive",
      });
    } finally {
      setCreatingAccount(false);
    }
  };

  const isConnectAccountComplete =
    connectAccount &&
    connectAccount.details_submitted &&
    connectAccount.charges_enabled;

  if (isCreator) {
    return (
      <div className="flex flex-col gap-6 w-full">
        <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-primary">
              Payment Account
            </h3>
            <p className="text-sm text-muted-foreground">
              Manage your payment account to receive earnings from partnerships
            </p>
          </div>

          {connectAccountLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span className="ml-2">Loading account information...</span>
            </div>
          ) : connectAccountError ? (
            <div className="flex flex-col items-center gap-6 py-8">
              <AlertCircle className="h-12 w-12 text-muted-foreground" />
              <div className="text-center max-w-md">
                <h4 className="text-lg font-medium text-primary mb-2">
                  Set Up Your Payment Account
                </h4>
                <p className="text-sm text-muted-foreground mb-6">
                  To receive earnings from your partnerships, you need to set up
                  a payment account. This will allow us to securely transfer
                  your earnings to your bank account.
                </p>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label
                      htmlFor="country"
                      className="flex items-center gap-2"
                    >
                      <Globe className="h-4 w-4" />
                      Where are you located or where is your business
                      incorporated?
                    </Label>
                    <Select
                      value={selectedCountry}
                      onValueChange={setSelectedCountry}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select your country/region" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {stripeCountryOptions.map((country) => (
                          <SelectItem key={country.code} value={country.code}>
                            <span className="flex items-center gap-2">
                              <span>{country.flag}</span>
                              <span>{country.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    onClick={handleCreateConnectAccount}
                    disabled={creatingAccount || !selectedCountry}
                    className="flex items-center gap-2 w-full"
                  >
                    {creatingAccount ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Set Up Payment Account
                  </Button>
                </div>
              </div>
            </div>
          ) : isConnectAccountComplete ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 p-4 rounded-lg bg-green-50 border border-green-200">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <div>
                  <p className="font-medium text-green-800">
                    Payment Account Active
                  </p>
                  <p className="text-sm text-green-600">
                    Your payment account is set up and ready to receive
                    earnings.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-sm font-medium text-muted-foreground">
                    Account ID
                  </p>
                  <p className="text-sm font-mono">{connectAccount.id}</p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-sm font-medium text-muted-foreground">
                    Country
                  </p>
                  <p className="text-sm">
                    {connectAccount.country?.toUpperCase()}
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                className="flex items-center gap-2 w-fit"
                onClick={() => {
                  // Link to Stripe Express dashboard
                  window.open(
                    `https://connect.stripe.com/express/oauth/authorize?stripe_user[email]=${user?.email}&redirect_uri=${encodeURIComponent(window.location.origin)}/dashboard/settings/billing&client_id=${import.meta.env.VITE_STRIPE_PUBLIC_KEY?.split("_")[1]}`,
                    "_blank",
                  );
                }}
              >
                <ExternalLink className="h-4 w-4" />
                Manage in Stripe Dashboard
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-6 py-8">
              <AlertCircle className="h-12 w-12 text-yellow-500" />
              <div className="text-center max-w-md">
                <h4 className="text-lg font-medium text-primary mb-2">
                  Complete Your Payment Setup
                </h4>
                <p className="text-sm text-muted-foreground mb-6">
                  Your payment account needs additional information to start
                  receiving payments.
                </p>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label
                      htmlFor="country"
                      className="flex items-center gap-2"
                    >
                      <Globe className="h-4 w-4" />
                      Where are you located or where is your business
                      incorporated?
                    </Label>
                    <Select
                      value={selectedCountry}
                      onValueChange={setSelectedCountry}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select your country/region" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {stripeCountryOptions.map((country) => (
                          <SelectItem key={country.code} value={country.code}>
                            <span className="flex items-center gap-2">
                              <span>{country.flag}</span>
                              <span>{country.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    onClick={handleCreateConnectAccount}
                    disabled={creatingAccount || !selectedCountry}
                    className="flex items-center gap-2 w-full"
                  >
                    {creatingAccount ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ExternalLink className="h-4 w-4" />
                    )}
                    Complete Setup
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Regular user (app founder) payment methods
  return (
    <div className="flex flex-col gap-6 w-full">
      <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-primary">
            Payment Methods
          </h3>
          <p className="text-sm text-muted-foreground">
            Add or update your payment information
          </p>
        </div>

        <Elements
          stripe={stripePromise}
          options={{
            mode: "setup",
            currency: "usd",
            customerSessionClientSecret: clientSecret,
            appearance: {
              theme: "night",
              variables: {
                spacingUnit: "4px",
                borderRadius: "4px",
                fontSizeBase: "14px",
              },
              rules: {
                ".Input": {
                  minWidth: "500px",
                },
              },
            },
          }}
        >
          <div className="w-full max-w-2xl">
            <StripePaymentElement />
          </div>
        </Elements>
      </div>
    </div>
  );
}

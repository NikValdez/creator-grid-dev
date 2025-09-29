import * as validators from "@/utils/validators";

import { COUNTRIES, FUNNEL_OPTIONS } from "@/constants/countries";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { Route as UserTypeRoute } from "@/routes/_app/_auth/onboarding/_layout.usertype";
import { api } from "~/convex/_generated/api";
import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-form-adapter";

export const Route = createFileRoute("/_app/_auth/onboarding/_layout/name")({
  component: OnboardingName,
  beforeLoad: () => ({
    title: `Getting Started`,
  }),
});

type OnboardingStep = "name" | "country" | "funnel";

export default function OnboardingName() {
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState<OnboardingStep>("name");
  const [selectedFunnel, setSelectedFunnel] = useState("");
  const { mutateAsync: updateUserDetails } = useMutation({
    mutationFn: useConvexMutation(api.app.updateUserDetails),
  });
  const navigate = useNavigate();

  // Determine which step to show based on user data
  useEffect(() => {
    if (!user) return;

    if (!user.name) {
      setCurrentStep("name");
    } else if (!user.placeOfResidence) {
      setCurrentStep("country");
    } else if (!user.howDidYouHearAboutUs) {
      setCurrentStep("funnel");
    } else {
      // All steps completed, navigate to next page
      navigate({ to: UserTypeRoute.fullPath });
    }
  }, [user, navigate]);

  const nameForm = useForm({
    validatorAdapter: zodValidator(),
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      setIsSubmitting(true);
      try {
        await updateUserDetails({
          name: value.name,
        });
        setCurrentStep("country");
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  const countryForm = useForm({
    validatorAdapter: zodValidator(),
    defaultValues: {
      country: "",
    },
    onSubmit: async ({ value }) => {
      setIsSubmitting(true);
      try {
        await updateUserDetails({
          placeOfResidence: value.country,
        });
        setCurrentStep("funnel");
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  const funnelForm = useForm({
    validatorAdapter: zodValidator(),
    defaultValues: {
      funnel: "",
      customFunnel: "",
    },
    onSubmit: async ({ value }) => {
      setIsSubmitting(true);
      try {
        const funnelValue =
          selectedFunnel === "other" ? value.customFunnel : value.funnel;
        await updateUserDetails({
          howDidYouHearAboutUs: funnelValue,
        });
        navigate({ to: UserTypeRoute.fullPath });
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  const renderNameStep = () => (
    <div className="mx-auto flex h-full w-full max-w-96 flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <span className="mb-2 select-none text-6xl">👋</span>
        <h3 className="text-center text-2xl font-medium text-primary">
          Welcome!
        </h3>
        <p className="text-center text-base font-normal text-primary/60">
          Let's get started by entering your name.
        </p>
      </div>
      <form
        className="flex w-full flex-col items-start gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          nameForm.handleSubmit();
        }}
      >
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="name" className="sr-only">
            Name
          </label>
          <nameForm.Field
            name="name"
            validators={{
              onSubmit: validators.name,
            }}
            children={(field) => (
              <Input
                placeholder="Name"
                autoComplete="off"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                className={`bg-transparent ${
                  field.state.meta?.errors.length > 0 &&
                  "border-destructive focus-visible:ring-destructive"
                }`}
              />
            )}
          />
        </div>

        <div className="flex flex-col">
          {nameForm.state.fieldMeta.name?.errors.length > 0 && (
            <span className="mb-2 text-sm text-destructive dark:text-destructive-foreground">
              {nameForm.state.fieldMeta.name?.errors.join(" ")}
            </span>
          )}
        </div>

        <Button type="submit" size="sm" className="w-full">
          {isSubmitting ? <Loader2 className="animate-spin" /> : "Continue"}
        </Button>
      </form>

      <p className="px-6 text-center text-sm font-normal leading-normal text-primary/60">
        You can update your information at any time from your account settings.
      </p>
    </div>
  );

  const renderCountryStep = () => (
    <div className="mx-auto flex h-full w-full max-w-96 flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <span className="mb-2 select-none text-6xl">🌍</span>
        <h3 className="text-center text-2xl font-medium text-primary">
          Where are you based?
        </h3>
        <p className="text-center text-base font-normal text-primary/60">
          This helps us provide location-specific features and support.
        </p>
      </div>
      <form
        className="flex w-full flex-col items-start gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          countryForm.handleSubmit();
        }}
      >
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="country" className="sr-only">
            Country
          </label>
          <countryForm.Field
            name="country"
            validators={{
              onSubmit: z.string().min(1, "Please select your country"),
            }}
            children={(field) => (
              <Select
                value={field.state.value}
                onValueChange={(value) => field.handleChange(value)}
              >
                <SelectTrigger
                  className={`bg-transparent ${
                    field.state.meta?.errors.length > 0 &&
                    "border-destructive focus-visible:ring-destructive"
                  }`}
                >
                  <SelectValue placeholder="Select your country" />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRIES.map((country) => (
                    <SelectItem key={country.code} value={country.code}>
                      <span className="flex items-center gap-2">
                        <span>{country.flag}</span>
                        <span>{country.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>

        <div className="flex flex-col">
          {countryForm.state.fieldMeta.country?.errors.length > 0 && (
            <span className="mb-2 text-sm text-destructive dark:text-destructive-foreground">
              {countryForm.state.fieldMeta.country?.errors.join(" ")}
            </span>
          )}
        </div>

        <Button type="submit" size="sm" className="w-full">
          {isSubmitting ? <Loader2 className="animate-spin" /> : "Continue"}
        </Button>
      </form>

      <p className="px-6 text-center text-sm font-normal leading-normal text-primary/60">
        You can update your information at any time from your account settings.
      </p>
    </div>
  );

  const renderFunnelStep = () => {
    const showCustomInput = selectedFunnel === "other";

    return (
      <div className="mx-auto flex h-full w-full max-w-96 flex-col items-center justify-center gap-6">
        <div className="flex flex-col items-center gap-2">
          <span className="mb-2 select-none text-6xl">🤔</span>
          <h3 className="text-center text-2xl font-medium text-primary">
            How did you hear about us?
          </h3>
          <p className="text-center text-base font-normal text-primary/60">
            This helps us understand how people discover our platform.
          </p>
        </div>
        <form
          className="flex w-full flex-col items-start gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            funnelForm.handleSubmit();
          }}
        >
          <div className="flex w-full flex-col gap-1.5">
            <label htmlFor="funnel" className="sr-only">
              How did you hear about us
            </label>
            <funnelForm.Field
              name="funnel"
              validators={{
                onSubmit: z.string().min(1, "Please select an option"),
              }}
              children={(field) => (
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    field.handleChange(value);
                    setSelectedFunnel(value);
                  }}
                >
                  <SelectTrigger
                    className={`bg-transparent ${
                      field.state.meta?.errors.length > 0 &&
                      "border-destructive focus-visible:ring-destructive"
                    }`}
                  >
                    <SelectValue placeholder="Select how you heard about us" />
                  </SelectTrigger>
                  <SelectContent>
                    {FUNNEL_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {showCustomInput && (
            <div className="flex w-full flex-col gap-1.5">
              <label htmlFor="customFunnel" className="sr-only">
                Please specify
              </label>
              <funnelForm.Field
                name="customFunnel"
                validators={{
                  onSubmit: z
                    .string()
                    .refine(
                      (value) =>
                        selectedFunnel !== "other" || (value && value.trim()),
                      "Please specify how you heard about us",
                    ),
                }}
                children={(field) => (
                  <Input
                    placeholder="Please specify..."
                    autoComplete="off"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    className={`bg-transparent ${
                      field.state.meta?.errors.length > 0 &&
                      "border-destructive focus-visible:ring-destructive"
                    }`}
                  />
                )}
              />
            </div>
          )}

          <div className="flex flex-col">
            {funnelForm.state.fieldMeta.funnel?.errors.length > 0 && (
              <span className="mb-2 text-sm text-destructive dark:text-destructive-foreground">
                {funnelForm.state.fieldMeta.funnel?.errors.join(" ")}
              </span>
            )}
            {funnelForm.state.fieldMeta.customFunnel?.errors.length > 0 && (
              <span className="mb-2 text-sm text-destructive dark:text-destructive-foreground">
                {funnelForm.state.fieldMeta.customFunnel?.errors.join(" ")}
              </span>
            )}
          </div>

          <Button type="submit" size="sm" className="w-full">
            {isSubmitting ? <Loader2 className="animate-spin" /> : "Continue"}
          </Button>
        </form>

        <p className="px-6 text-center text-sm font-normal leading-normal text-primary/60">
          You can update your information at any time from your account
          settings.
        </p>
      </div>
    );
  };

  if (currentStep === "name") {
    return renderNameStep();
  } else if (currentStep === "country") {
    return renderCountryStep();
  } else if (currentStep === "funnel") {
    return renderFunnelStep();
  }

  return null;
}

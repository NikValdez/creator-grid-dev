import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Route as CreatorProfilePage } from "@/routes/_app/_auth/creators/$creatorId";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { formatDate } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-form-adapter";

// Mock data for creator partnerships - replace with real data later
const mockCreatorPartnerships = {
  active: [
    {
      creatorId: "1",
      partnershipId: "1",
      creatorName: "John Doe",
      startDate: "2024-01-01",
      endDate: "2024-12-31",
      status: "active",
    },
  ],
  pending: [
    {
      creatorId: "2",
      partnershipId: "2",
      creatorName: "Jane Smith",
      dateApplied: "2024-03-01",
      status: "submitted",
    },
    {
      creatorId: "3",
      partnershipId: "3",
      creatorName: "Mike Johnson",
      dateApplied: "2024-03-10",
      status: "action_required",
    },
  ],
  expired: [
    {
      creatorId: "4",
      partnershipId: "4",
      creatorName: "Sarah Wilson",
      startDate: "2023-01-01",
      endDate: "2023-12-31",
      status: "expired",
    },
  ],
};

const formValidator = {
  brief: z.string().min(1, "Brief is required"),
  testflight: z.string().url("Must be a valid URL"),
  budgetCpmMin: z.string().optional(),
  budgetCpmMax: z.string().optional(),
  budgetFlatFeeMin: z.string().optional(),
  budgetFlatFeeMax: z.string().optional(),
};

export default function AppsPartnerships() {
  const { mutateAsync: updateApp, isPending: isSubmitting } = useMutation({
    mutationFn: useConvexMutation(api.apps.updateApp),
  });
  const { appId } = useAccount();
  const [editingApp, setEditingApp] = useState(false);

  const { data: app, isLoading: isLoadingApp } = useQuery(
    convexQuery(api.apps.getApp, {
      appId: appId,
    }),
  );

  const navigate = useNavigate();

  const form = useForm({
    validatorAdapter: zodValidator(),
    defaultValues: {
      brief: app?.creatorBrief ?? "",
      testflight: app?.testflight ?? "",
      budgetCpmMin: app?.budgetCpmMin ?? "",
      budgetCpmMax: app?.budgetCpmMax ?? "",
      budgetFlatFeeMin: app?.budgetFlatFeeMin ?? "",
      budgetFlatFeeMax: app?.budgetFlatFeeMax ?? "",
    },
    onSubmit: async ({ value }) => {
      if (!appId) throw new Error("App ID is required");

      await updateApp({
        appId,
        brief: value.brief,
        testflight: value.testflight,
        budgetCpmMin: Number(value.budgetCpmMin),
        budgetCpmMax: Number(value.budgetCpmMax),
        budgetFlatFeeMin: Number(value.budgetFlatFeeMin),
        budgetFlatFeeMax: Number(value.budgetFlatFeeMax),
        status: "active",
      });

      if (editingApp) {
        setEditingApp(false);
      }
    },
  });

  const templateBrief = `
# Content Goals
We're looking for creators to:
- Create engaging content showcasing our app's key features
- Share authentic experiences using our app
- Help build brand awareness and drive app installs

# Content Guidelines

## What Works Well
- Tutorial-style content showing how to use specific features
- Before/after transformations or results
- Day-in-the-life content incorporating our app
- Authentic testimonials and user experiences
- Quick tips and tricks for getting the most out of the app

## Content Examples
1. [INSERT LINK]
2. [INSERT LINK]
3. [INSERT LINK]

## Tone & Style
- Authentic and relatable
- Educational but entertaining
- Professional yet approachable
- Positive and solution-focused

## Do's
- Demonstrate actual app features and functionality
- Share personal experiences and results
- Include clear call-to-actions for app installation
- Maintain high production quality
- Show app interface clearly when relevant

## Don'ts
- No misleading claims or false promises
- Avoid negative comparisons with competitors
- Don't share sensitive user information
- No inappropriate or offensive content
- Don't make medical/financial claims unless verified

# Posting Guidelines
- Tag our official accounts
- Use the following hashtags: [INSERT HASHTAGS]
- Post during peak engagement hours (specific to your timezone)

# Key Messaging Points
- Main value proposition: [Your app's main benefit]
- Target audience: [Who benefits most from your app]
- Key differentiators: [What makes your app unique]
- Current user testimonials: [If available]

We're excited to see what you create!
`;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "text-green-500";
      case "paused":
        return "text-yellow-500";
      case "action_required":
      case "rejected":
        return "text-red-500";
      case "submitted":
        return "text-blue-500";
      case "expired":
        return "text-gray-500";
      default:
        return "text-primary";
    }
  };

  const getStatusDisplayText = (status: string) => {
    switch (status) {
      case "submitted":
        return "Waiting for Review";
      case "action_required":
        return "Waiting for Creator";
      case "active":
        return "Active";
      case "paused":
        return "Paused";
      case "rejected":
        return "Rejected";
      case "expired":
        return "Expired";
      default:
        return status.charAt(0).toUpperCase() + status.slice(1);
    }
  };

  const handleApplicationClick = (creatorId: string) => {
    navigate({
      to: CreatorProfilePage.fullPath,
      params: { creatorId },
    });
  };

  if (isLoadingApp) {
    return (
      <div className="absolute inset-0 flex h-full w-full items-center justify-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (app?.status !== "active" || editingApp) {
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
          <h1 className="text-2xl font-bold">Start Accepting Applications</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              form.handleSubmit();
            }}
            className="flex flex-col gap-6"
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label htmlFor="brief" className="text-sm font-medium">
                  Creator Brief
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => form.setFieldValue("brief", templateBrief)}
                  className="text-xs"
                >
                  Use Template
                </Button>
              </div>
              <form.Field
                name="brief"
                validators={{
                  onSubmit: formValidator.brief,
                }}
                children={(field) => (
                  <Textarea
                    id="brief"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="Describe what you're looking for in creators..."
                    className={`min-h-[200px] font-mono text-sm ${
                      field.state.meta?.errors.length > 0 &&
                      "border-destructive focus-visible:ring-destructive"
                    }`}
                    required
                  />
                )}
              />
              {form.state.fieldMeta.brief?.errors.length > 0 && (
                <span className="text-sm text-destructive">
                  {form.state.fieldMeta.brief.errors.join(" ")}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="testflight" className="text-sm font-medium">
                TestFlight Link
              </label>
              <form.Field
                name="testflight"
                validators={{
                  onSubmit: formValidator.testflight,
                }}
                children={(field) => (
                  <Input
                    id="testflight"
                    type="url"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    placeholder="https://testflight.apple.com/join/..."
                    className={`${
                      field.state.meta?.errors.length > 0
                        ? "border-destructive focus-visible:ring-destructive"
                        : ""
                    }`}
                    required
                  />
                )}
              />
              {form.state.fieldMeta.testflight?.errors.length > 0 && (
                <span className="text-sm text-destructive">
                  {form.state.fieldMeta.testflight.errors.join(" ")}
                </span>
              )}
            </div>

            {/* Budget Section */}
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-medium text-primary/60">
                Budget (Optional)
              </h3>

              {/* CPM Rate */}
              <div className="flex flex-col gap-2">
                <label htmlFor="budgetCpm" className="text-sm">
                  CPM Rate (Cost per 1000 views)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60">
                      $
                    </span>
                    <form.Field
                      name="budgetCpmMin"
                      children={(field) => (
                        <Input
                          id="budgetCpmMin"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Min"
                          className="pl-7"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      )}
                    />
                  </div>
                  <span className="text-primary/60">to</span>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60">
                      $
                    </span>
                    <form.Field
                      name="budgetCpmMax"
                      children={(field) => (
                        <Input
                          id="budgetCpmMax"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Max"
                          className="pl-7"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      )}
                    />
                  </div>
                  <span className="text-sm text-primary/60">per 1k views</span>
                </div>
              </div>

              {/* Flat Fee */}
              <div className="flex flex-col gap-2">
                <label htmlFor="budgetFlatFee" className="text-sm">
                  Flat Fee per Video
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60">
                      $
                    </span>
                    <form.Field
                      name="budgetFlatFeeMin"
                      children={(field) => (
                        <Input
                          id="budgetFlatFeeMin"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Min"
                          className="pl-7"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      )}
                    />
                  </div>
                  <span className="text-primary/60">to</span>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/60">
                      $
                    </span>
                    <form.Field
                      name="budgetFlatFeeMax"
                      children={(field) => (
                        <Input
                          id="budgetFlatFeeMax"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Max"
                          className="pl-7"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      )}
                    />
                  </div>
                  <span className="text-sm text-primary/60">per video</span>
                </div>
              </div>
            </div>

            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting]}
            >
              {([canSubmit]) => (
                <Button
                  type="submit"
                  className="w-fit"
                  disabled={!canSubmit || isSubmitting}
                >
                  {isSubmitting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    "Start Accepting Applications"
                  )}
                </Button>
              )}
            </form.Subscribe>
          </form>
        </div>
      </div>
    );
  }

  // Combine all partnerships and sort them by status priority
  const allPartnerships = [
    ...mockCreatorPartnerships.active.map((p) => ({ ...p, group: "Active" })),
    ...mockCreatorPartnerships.pending.map((p) => ({ ...p, group: "Pending" })),
    ...mockCreatorPartnerships.expired.map((p) => ({ ...p, group: "Expired" })),
  ];

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex items-center justify-between">
          <div />
          <Button
            variant="secondary"
            onClick={() => setEditingApp(!editingApp)}
          >
            Edit Brief & TestFlight
          </Button>
        </div>

        <div className="rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-border bg-secondary">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                    Creator Name
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                    Start/Apply Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                    End Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {allPartnerships.map((partnership) => {
                  return (
                    <tr
                      key={partnership.creatorId}
                      className="cursor-pointer hover:bg-secondary/50"
                      onClick={() => {
                        handleApplicationClick(partnership.creatorId);
                      }}
                    >
                      <td className="px-6 py-4 text-sm text-primary hover:underline">
                        {partnership.creatorName}
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        {formatDate(
                          "dateApplied" in partnership
                            ? partnership.dateApplied
                            : partnership.startDate,
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        {"endDate" in partnership
                          ? formatDate(partnership.endDate)
                          : "-"}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`font-medium ${getStatusColor(
                            partnership.status,
                          )}`}
                        >
                          {getStatusDisplayText(partnership.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

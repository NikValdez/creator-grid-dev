import { ChevronLeft, ExternalLink, Loader2 } from "lucide-react";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import { Doc } from "@cvx/_generated/dataModel";
import { ERRORS } from "~/errors";
import { Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { useForm } from "@tanstack/react-form";
import { useToast } from "@/components/ui/use-toast";
import { z } from "zod";

// Validation schema for the application form
const applicationSchema = z.object({
  productDemoVideo1: z.string().url("Please provide a valid URL"),
  productDemoVideo2: z.string().url("Please provide a valid URL").optional(),
  pitchVideo: z.string().url("Please provide a valid URL"),
  additionalInfo: z.string().optional(),
});

type ApplicationData = z.infer<typeof applicationSchema>;

export default function PartnershipApplication({
  selectedApp,
  setSelectedApp,
}: {
  selectedApp: Doc<"apps"> | null;
  setSelectedApp: (app: Doc<"apps"> | null) => void;
}) {
  const { data: existingApplication } = useQuery(
    convexQuery(api.applications.getApplicationForApp, {
      appId: selectedApp?._id,
    }),
  );

  const { mutateAsync: submitApplication, isPending: isSubmitting } =
    useMutation({
      mutationFn: useConvexMutation(api.applications.submitApplication),
    });

  const { toast } = useToast();

  const form = useForm<ApplicationData>({
    defaultValues: {
      productDemoVideo1: "",
      productDemoVideo2: undefined,
      pitchVideo: "",
      additionalInfo: undefined,
    },
    onSubmit: async ({ value }) => {
      if (!selectedApp) return;

      try {
        const validatedData = applicationSchema.parse(value);

        const links = [
          validatedData.productDemoVideo1,
          validatedData.pitchVideo,
        ];

        if (validatedData.productDemoVideo2) {
          links.push(validatedData.productDemoVideo2);
        }

        await submitApplication({
          appId: selectedApp._id,
          links,
          additionalInfo: validatedData.additionalInfo,
        });

        toast({
          title: "Application submitted successfully",
          description: "You will be notified when your application is reviewed",
        });
      } catch (error) {
        console.error("Submission error:", error);
        toast({
          title: "Failed to submit application",
          description:
            error instanceof ConvexError
              ? error.data
              : ERRORS.SOMETHING_WENT_WRONG,
          variant: "destructive",
        });
      }
    },
  });

  if (!selectedApp) {
    return null;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center">
        <Button variant="ghost" onClick={() => setSelectedApp(null)}>
          <ChevronLeft className="h-4 w-4 mt-1" />
          Back
        </Button>
        <div className="flex-1 text-center">
          <h2 className="text-2xl font-bold text-primary">
            Partnership Application
          </h2>
          <p className="text-base text-primary/60">
            Apply to partner with {selectedApp.name}
          </p>
        </div>
        <div className="w-[72px]"></div>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-3">
          <img
            className="h-8 w-8 rounded-full object-cover"
            alt={selectedApp.name}
            src={
              selectedApp.logo ??
              `https://api.dicebear.com/9.x/shapes/svg?seed=${selectedApp._id}`
            }
          />
          <div>
            <h3 className="text-xl font-semibold text-primary">
              {selectedApp.name}
            </h3>
            <p className="text-sm text-primary/60">{selectedApp.description}</p>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          <div>
            <h4 className="font-medium text-primary">What We're Looking For</h4>
            <p className="mt-2 text-sm text-primary/60">
              {selectedApp.creatorBrief}
            </p>
          </div>

          {(selectedApp.budgetCpmMin ||
            selectedApp.budgetCpmMax ||
            selectedApp.budgetFlatFeeMin ||
            selectedApp.budgetFlatFeeMax) && (
            <div>
              <h4 className="font-medium text-primary">Budget</h4>
              <div className="mt-2 space-y-2">
                {(selectedApp.budgetCpmMin || selectedApp.budgetCpmMax) && (
                  <p className="text-sm text-primary/60">
                    CPM: ${selectedApp.budgetCpmMin ?? 0} - $
                    {selectedApp.budgetCpmMax}
                  </p>
                )}
                {(selectedApp.budgetFlatFeeMin ||
                  selectedApp.budgetFlatFeeMax) && (
                  <p className="text-sm text-primary/60">
                    Flat Fee: ${selectedApp.budgetFlatFeeMin ?? 0} - $
                    {selectedApp.budgetFlatFeeMax}
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <h4 className="font-medium text-primary">Try the App</h4>
            <div className="mt-2 flex flex-wrap gap-3">
              {selectedApp.iosAppStoreLink && (
                <a
                  href={selectedApp.iosAppStoreLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                >
                  <ExternalLink className="h-4 w-4" />
                  App Store
                </a>
              )}
              {selectedApp.androidAppStoreLink && (
                <a
                  href={selectedApp.androidAppStoreLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                >
                  <ExternalLink className="h-4 w-4" />
                  Play Store
                </a>
              )}
              <a
                href={selectedApp.testflight}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
              >
                <ExternalLink className="h-4 w-4" />
                TestFlight (Extended Trial)
              </a>
            </div>
          </div>
        </div>
      </Card>

      {existingApplication ? (
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <h4 className="font-medium text-primary">Application Status</h4>
            <span
              className={`rounded-full px-3 py-1 text-sm capitalize ${
                existingApplication.status === "pending"
                  ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-200"
                  : existingApplication.status === "approved"
                    ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                    : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200"
              }`}
            >
              {existingApplication.status}
            </span>
          </div>
          {existingApplication.status === "rejected" &&
            existingApplication.rejectionReason && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3">
                <Info className="h-5 w-5 text-destructive" />
                <p className="text-sm font-medium text-destructive">
                  {existingApplication.rejectionReason}
                </p>
              </div>
            )}
          <div className="flex flex-col gap-4">
            {existingApplication.status === "pending" && (
              <div className="flex items-center gap-2 rounded-lg">
                <Info className="h-5 w-5 text-primary/60" />
                <p className="text-sm text-primary/60">
                  You will be notified when your application is reviewed
                </p>
              </div>
            )}

            <div className="space-y-2">
              <h5 className="text-sm font-medium text-primary">
                Submitted Videos
              </h5>
              <div className="flex flex-col gap-2">
                {existingApplication.links?.map((link, i) => (
                  <a
                    key={i}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm text-primary/60 hover:text-primary"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {link}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
          className="space-y-6"
        >
          <div className="space-y-6">
            <div className="space-y-4">
              <div>
                <h4 className="font-medium text-primary">
                  Product Demo Videos
                </h4>
                <p className="text-sm text-primary/60">
                  Create 1-2 unpublished YouTube Shorts demonstrating how you
                  would promote {selectedApp.name}
                </p>
              </div>

              <form.Field
                name="productDemoVideo1"
                validators={{
                  onChange: ({ value }) => {
                    try {
                      applicationSchema.shape.productDemoVideo1.parse(value);
                      return undefined;
                    } catch (error) {
                      if (error instanceof z.ZodError) {
                        return error.errors[0].message;
                      }
                      return "Invalid URL format";
                    }
                  },
                }}
                children={(field) => (
                  <div className="flex flex-col gap-1.5">
                    <Input
                      placeholder="YouTube link to your first demo video (required)"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      className={`bg-transparent ${
                        field.state.meta.errors.length > 0 &&
                        "border-destructive focus-visible:ring-destructive"
                      }`}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <span className="text-sm text-destructive">
                        {field.state.meta.errors.join(" ")}
                      </span>
                    )}
                  </div>
                )}
              />

              <form.Field
                name="productDemoVideo2"
                validators={{
                  onChange: ({ value }) => {
                    if (!value) return undefined;
                    try {
                      applicationSchema.shape.productDemoVideo2.parse(value);
                      return undefined;
                    } catch (error) {
                      if (error instanceof z.ZodError) {
                        return error.errors[0].message;
                      }
                      return "Invalid URL format";
                    }
                  },
                }}
                children={(field) => (
                  <div className="flex flex-col gap-1.5">
                    <Input
                      placeholder="YouTube link to your second demo video (optional)"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      className={`bg-transparent ${
                        field.state.meta.errors.length > 0 &&
                        "border-destructive focus-visible:ring-destructive"
                      }`}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <span className="text-sm text-destructive">
                        {field.state.meta.errors.join(" ")}
                      </span>
                    )}
                  </div>
                )}
              />

              <div>
                <h4 className="font-medium text-primary">Talking Head Video</h4>
                <p className="text-sm text-primary/60">
                  Share a video of yourself explaining why you're interested in
                  partnering with {selectedApp.name}
                </p>
              </div>

              <form.Field
                name="pitchVideo"
                validators={{
                  onChange: ({ value }) => {
                    try {
                      applicationSchema.shape.pitchVideo.parse(value);
                      return undefined;
                    } catch (error) {
                      if (error instanceof z.ZodError) {
                        return error.errors[0].message;
                      }
                      return "Invalid URL format";
                    }
                  },
                }}
                children={(field) => (
                  <div className="flex flex-col gap-1.5">
                    <Input
                      placeholder="YouTube link to your pitch video (required)"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      className={`bg-transparent ${
                        field.state.meta.errors.length > 0 &&
                        "border-destructive focus-visible:ring-destructive"
                      }`}
                    />
                    {field.state.meta.errors.length > 0 && (
                      <span className="text-sm text-destructive">
                        {field.state.meta.errors.join(" ")}
                      </span>
                    )}
                  </div>
                )}
              />
            </div>
          </div>

          <div>
            <h4 className="font-medium text-primary">Anything Else?</h4>
            <p className="text-sm text-primary/60">
              Share any additional information that might be relevant to your
              application
            </p>

            <form.Field
              name="additionalInfo"
              children={(field) => (
                <div className="mt-2 flex flex-col gap-1.5">
                  <Textarea
                    placeholder="Additional information (optional)"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                    className="bg-transparent"
                    rows={4}
                  />
                </div>
              )}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loader2 className="animate-spin" />
            ) : (
              "Submit Application"
            )}
          </Button>
        </form>
      )}
    </div>
  );
}

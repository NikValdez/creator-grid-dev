import { ExternalLink, Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Doc } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { api } from "@cvx/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import siteConfig from "~/site.config";
import { useForm } from "@tanstack/react-form";
import { usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { z } from "zod";

const videoUrlPattern =
  /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|drive\.google\.com\/)[a-zA-Z0-9_\-/?=&]+/;

// Validation schema for the application form
const applicationSchema = z.object({
  productDemoVideo1: z
    .string()
    .regex(
      videoUrlPattern,
      "Please provide a valid YouTube or Google Drive video URL",
    ),
  productDemoVideo2: z
    .string()
    .regex(
      videoUrlPattern,
      "Please provide a valid YouTube or Google Drive video URL",
    )
    .optional(),
  pitchVideo: z
    .string()
    .regex(
      videoUrlPattern,
      "Please provide a valid YouTube or Google Drive video URL",
    ),
});

type ApplicationData = z.infer<typeof applicationSchema>;

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/partnerships/apply",
)({
  component: ApplyPartnership,
  beforeLoad: () => ({
    title: `${siteConfig.siteTitle} - Apply for Partnership`,
    headerTitle: "Apply for Partnership",
    headerDescription: "Apply to partner with an app",
  }),
});

function ApplyPartnership() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState<Doc<"apps"> | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    results: appsAvailableForPartnerships,
    status: appsAvailableForPartnershipsStatus,
    loadMore: loadMoreAppsAvailableForPartnerships,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedAppsAvailableForPartnerships,
    {},
    { initialNumItems: 10 },
  );

  const form = useForm<ApplicationData>({
    defaultValues: {
      productDemoVideo1: "",
      productDemoVideo2: "",
      pitchVideo: "",
    },
    onSubmit: async ({ value }) => {
      try {
        setIsSubmitting(true);
        const validatedData = applicationSchema.parse(value);
        // TODO: Implement actual submission logic
        console.log({ selectedApp, formData: validatedData });
        await new Promise((resolve) => setTimeout(resolve, 1000)); // Simulate API call
      } catch (error) {
        console.error("Validation error:", error);
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  return (
    <div className="flex h-full w-full flex-col gap-8 bg-secondary p-8 dark:bg-black">
      <div className="mx-auto w-full max-w-3xl">
        {!selectedApp ? (
          <div className="space-y-6">
            <div className="flex flex-col items-start gap-2">
              <h2 className="text-2xl font-bold text-primary">
                Search for an App
              </h2>
              <p className="text-base text-primary/60">
                Find the app you'd like to partner with
              </p>
            </div>

            <Input
              type="text"
              placeholder="Search apps..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent"
            />

            <div className="space-y-4">
              {appsAvailableForPartnerships.map((app) => (
                <Card
                  key={app._id}
                  className="cursor-pointer p-4 transition-colors hover:bg-secondary/50"
                  onClick={() => setSelectedApp(app)}
                >
                  <div className="flex items-center gap-3">
                    {app.logo ? (
                      <div dangerouslySetInnerHTML={{ __html: app.logo }} />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-gradient-to-br from-purple-400 from-10% via-pink-300 to-red-500" />
                    )}
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-primary">
                        {app.name}
                      </h3>
                      <p className="text-sm text-primary/60">
                        {app.description}
                      </p>
                      <div className="mt-2 flex gap-3">
                        {app.iosAppStoreLink && (
                          <a
                            href={app.iosAppStoreLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary/60 hover:text-primary"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLink className="h-3 w-3" />
                            iOS App Store
                          </a>
                        )}
                        {app.androidAppStoreLink && (
                          <a
                            href={app.androidAppStoreLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary/60 hover:text-primary"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLink className="h-3 w-3" />
                            Android Play Store
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-primary">
                  Partnership Application
                </h2>
                <p className="text-base text-primary/60">
                  Apply to partner with {selectedApp.name}
                </p>
              </div>
              <Button variant="ghost" onClick={() => setSelectedApp(null)}>
                Change App
              </Button>
            </div>

            <Card className="p-6">
              <div className="flex items-center gap-3">
                {selectedApp.logo ? (
                  <div dangerouslySetInnerHTML={{ __html: selectedApp.logo }} />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-gradient-to-br from-purple-400 from-10% via-pink-300 to-red-500" />
                )}
                <div>
                  <h3 className="text-xl font-semibold text-primary">
                    {selectedApp.name}
                  </h3>
                  <p className="text-sm text-primary/60">
                    {selectedApp.description}
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-6">
                <div>
                  <h4 className="font-medium text-primary">
                    What We're Looking For
                  </h4>
                  <p className="mt-2 text-sm text-primary/60">
                    {selectedApp.description}
                  </p>
                </div>

                {selectedApp.budgetCpmMax ||
                  (selectedApp.budgetFlatFeeMax && (
                    <div>
                      <h4 className="font-medium text-primary">Budget</h4>
                      <div className="mt-2 space-y-1">
                        {selectedApp.budgetFlatFeeMin && (
                          <p className="text-sm text-primary/60">
                            <span className="font-medium">
                              Flat Fee Per Video:
                            </span>{" "}
                            ${selectedApp.budgetFlatFeeMin} - $
                            {selectedApp.budgetFlatFeeMax}
                          </p>
                        )}
                        {selectedApp.budgetCpmMin && (
                          <p className="flex items-center gap-1.5 text-sm text-primary/60">
                            <span className="font-medium">CPM:</span> $
                            {selectedApp.budgetCpmMin} - $
                            {selectedApp.budgetCpmMax}
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Info className="h-4 w-4 cursor-help text-primary/40" />
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p className="max-w-[200px] text-xs">
                                    CPM (Cost Per Mille) is the amount paid per
                                    1,000 views on your video
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}

                <div>
                  <h4 className="font-medium text-primary">Try the App</h4>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <a
                      href="#"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                    >
                      <ExternalLink className="h-4 w-4" />
                      App Store
                    </a>
                    <a
                      href="#"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                    >
                      <ExternalLink className="h-4 w-4" />
                      TestFlight (Extended Trial)
                    </a>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium text-primary">
                    Top Performing Content
                  </h4>
                  <div className="mt-2 space-y-2">
                    <a
                      href="https://youtube.com/watch?v=example1"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm text-primary/60 hover:text-primary"
                    >
                      "How to Maximize Your Workout" - 1.2M views
                    </a>
                    <a
                      href="https://youtube.com/watch?v=example2"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm text-primary/60 hover:text-primary"
                    >
                      "5 Hidden Features You Need to Try" - 800K views
                    </a>
                  </div>
                </div>
              </div>
            </Card>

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
                      Create 1-2 unpublished YouTube Shorts demonstrating how
                      you would promote {selectedApp.name}
                    </p>
                  </div>

                  <form.Field
                    name="productDemoVideo1"
                    validators={{
                      onChange: ({ value }) => {
                        try {
                          applicationSchema.shape.productDemoVideo1.parse(
                            value,
                          );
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
                          applicationSchema.shape.productDemoVideo2.parse(
                            value,
                          );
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
                    <h4 className="font-medium text-primary">
                      Talking Head Video
                    </h4>
                    <p className="text-sm text-primary/60">
                      Share a video of yourself explaining why you're interested
                      in partnering with {selectedApp.name}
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

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  "Submit Application"
                )}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

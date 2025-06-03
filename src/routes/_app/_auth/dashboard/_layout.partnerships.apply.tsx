import { Doc, Id } from "@cvx/_generated/dataModel";
import { useEffect, useState } from "react";
import { usePaginatedQuery, useQuery } from "convex/react";

import { Card } from "@/components/ui/card";
import { ExternalLink } from "lucide-react";
import FloatingChat from "@/components/Chat/FloatingChat";
import { Input } from "@/components/ui/input";
import PartnershipApplication from "@/components/Partnership/PartnershipApplication";
import { api } from "@cvx/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import siteConfig from "~/site.config";
import { useAccount } from "@/state/useAccount";

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/partnerships/apply",
)({
  component: ApplyPartnership,
  beforeLoad: () => ({
    title: `${siteConfig.siteTitle} - Apply for Partnership`,
    headerTitle: "Apply for Partnership",
    headerDescription: "Apply to partner with an app",
  }),
  validateSearch: (search: Record<string, unknown>) => {
    return {
      selectedAppId: (search.selectedAppId as string | undefined) || undefined,
    };
  },
});

function ApplyPartnership() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState<Doc<"apps"> | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const search = Route.useSearch();
  const { selectedAppId } = search;

  const { creatorId } = useAccount();

  const creator = useQuery(api.creators.getCreatorByCreatorId, {
    creatorId: creatorId as Id<"creators">,
  });

  const hasAppliedOrPartneredWithApp = useQuery(
    api.helpers.isAppFounderOrAppCreator,
    {
      accountType: "creator",
      appId: selectedApp?._id,
    },
  );

  const { results: appsAvailableForPartnerships } = usePaginatedQuery(
    api.partnerships.getPaginatedAppsAvailableForPartnerships,
    {},
    { initialNumItems: 10 },
  );

  useEffect(() => {
    if (selectedAppId && appsAvailableForPartnerships.length > 0) {
      const app = appsAvailableForPartnerships.find(
        (app) => app._id === selectedAppId,
      );
      if (app) {
        setSelectedApp(app);
      }
    }
  }, [selectedAppId, appsAvailableForPartnerships]);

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
              {appsAvailableForPartnerships
                .filter((app) =>
                  app.name.toLowerCase().includes(searchQuery.toLowerCase()),
                )
                .map((app) => (
                  <Card
                    key={app._id}
                    className="cursor-pointer p-4 transition-colors hover:bg-secondary/50"
                    onClick={() => setSelectedApp(app)}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        className="h-8 w-8 rounded-full object-cover"
                        alt={app.name}
                        src={
                          app.logo ??
                          `https://api.dicebear.com/9.x/shapes/svg?seed=${app._id}`
                        }
                      />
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
          <div>
            <PartnershipApplication
              selectedApp={selectedApp}
              setSelectedApp={setSelectedApp}
            />
            {creator && hasAppliedOrPartneredWithApp && (
              <FloatingChat
                creator={creator}
                appId={selectedApp._id}
                isChatOpen={isChatOpen}
                setIsChatOpen={setIsChatOpen}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

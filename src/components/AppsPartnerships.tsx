import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatDate,
  getStatusColor,
  getStatusDisplayText,
} from "@/utils/format";

import { Button } from "@/components/ui/button";
import { Route as CreatorProfilePage } from "@/routes/_app/_auth/creators/$creatorId";
import EditAppInfo from "./EditAppInfo";
import { Loader2 } from "lucide-react";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { usePaginatedQuery } from "convex/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

export default function AppsPartnerships() {
  const { appId } = useAccount();
  const [editingApp, setEditingApp] = useState(false);

  const { data: app, isLoading: isLoadingApp } = useQuery(
    convexQuery(api.apps.getApp, {
      appId: appId,
    }),
  );

  const {
    results: contracts,
    status: contractsStatus,
    loadMore: loadMoreContracts,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnershipsAndApplicationsForApp,
    { appId: appId, type: "contracts" },
    { initialNumItems: 10 },
  );

  const {
    results: applications,
    status: applicationsStatus,
    loadMore: loadMoreApplications,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnershipsAndApplicationsForApp,
    { appId: appId, type: "applications" },
    { initialNumItems: 10 },
  );

  const navigate = useNavigate();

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
      <EditAppInfo
        editingApp={editingApp}
        setEditingApp={setEditingApp}
        app={app}
      />
    );
  }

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

        <Tabs defaultValue="contracts" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-8">
            <TabsTrigger value="contracts">Partnerships</TabsTrigger>
            <TabsTrigger value="applications">
              Applications
              {applications?.filter((app) => app.status === "pending").length >
                0 && (
                <span className="ml-2 px-2 py-0.5 text-xs bg-primary/10 rounded-full">
                  {
                    applications.filter((app) => app.status === "pending")
                      .length
                  }
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="contracts" className="mt-0">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border bg-secondary">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Creator Name
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Start Date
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
                    {contractsStatus === "LoadingMore" ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-4 text-center">
                          <Loader2 className="animate-spin" />
                        </td>
                      </tr>
                    ) : contracts && contracts.length > 0 ? (
                      contracts.map((partnership) => (
                        <tr
                          key={partnership.creatorId}
                          className="cursor-pointer hover:bg-secondary/50"
                          onClick={() => {
                            handleApplicationClick(partnership.creatorId);
                          }}
                        >
                          <td className="px-6 py-4 text-sm text-primary hover:underline">
                            {partnership.creator?.name}
                          </td>
                          <td className="px-6 py-4 text-sm text-primary">
                            {formatDate(
                              new Date(partnership._creationTime).toISOString(),
                            )}
                          </td>
                          <td className="px-6 py-4 text-sm text-primary">-</td>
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
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-6 py-4 text-center text-primary/60"
                        >
                          No partnerships found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {contracts &&
                contracts.length > 0 &&
                contractsStatus === "CanLoadMore" && (
                  <div className="flex justify-center p-4 border-t border-border">
                    <Button
                      variant="outline"
                      onClick={() => loadMoreContracts(10)}
                    >
                      Load More
                    </Button>
                  </div>
                )}
            </div>
          </TabsContent>

          <TabsContent value="applications" className="mt-0">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border bg-secondary">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Creator Name
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Apply Date
                      </th>

                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {applicationsStatus === "LoadingMore" ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-4 text-center">
                          <Loader2 className="animate-spin" />
                        </td>
                      </tr>
                    ) : applications && applications.length > 0 ? (
                      applications.map((partnership) => (
                        <tr
                          key={partnership.creatorId}
                          className="cursor-pointer hover:bg-secondary/50"
                          onClick={() => {
                            handleApplicationClick(partnership.creatorId);
                          }}
                        >
                          <td className="px-6 py-4 text-sm text-primary hover:underline">
                            {partnership.creator?.name}
                          </td>
                          <td className="px-6 py-4 text-sm text-primary">
                            {formatDate(
                              new Date(partnership._creationTime).toISOString(),
                            )}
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
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-6 py-4 text-center text-primary/60"
                        >
                          No applications found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {applications &&
                applications.length > 0 &&
                applicationsStatus === "CanLoadMore" && (
                  <div className="flex justify-center p-4 border-t border-border">
                    <Button
                      variant="outline"
                      onClick={() => loadMoreApplications(10)}
                    >
                      Load More
                    </Button>
                  </div>
                )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

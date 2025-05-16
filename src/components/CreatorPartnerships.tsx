import { Doc, Id } from "@cvx/_generated/dataModel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { Route as ApplyPartnershipRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.apply";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { Route as PartnershipIdRoute } from "@/routes/_app/_auth/partnerships/$partnershipId";
import { api } from "@cvx/_generated/api";
import { cn } from "@/utils/misc";
import { formatDate } from "@/utils/format";
import { useNavigate } from "@tanstack/react-router";
import { usePaginatedQuery } from "convex/react";

interface BasePartnership {
  _id: string;
  _creationTime: number;
  appId: Id<"apps">;
  app: Doc<"apps"> | null;
  type: string;
}

interface Contract extends BasePartnership {
  startDate: number;
  endDate: number;
  status: "draft" | "active" | "completed" | "terminated";
  currency: string;
  requiredVideoCount: number;
  flatFeePerVideo?: number;
  perViewPayment?: number;
  minimumViewsRequiredPerVideo?: number;
  maximumPaymentCapPerVideo?: number;
}

interface Application extends BasePartnership {
  status: "pending" | "approved" | "rejected";
  message?: string;
  links?: string[];
  respondedAt?: number;
  rejectionReason?: string;
}

type Partnership = Contract | Application;

export default function CreatorPartnerships() {
  const navigate = useNavigate();

  const {
    results: contracts,
    status: contractsStatus,
    loadMore: loadMoreContracts,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnerships,
    { type: "contracts" },
    { initialNumItems: 10 },
  );

  const {
    results: applications,
    status: applicationsStatus,
    loadMore: loadMoreApplications,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnerships,
    { type: "applications" },
    { initialNumItems: 10 },
  );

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

  const handlePartnershipClick = (partnership: Partnership) => {
    navigate({
      to: PartnershipIdRoute.fullPath,
      params: { partnershipId: partnership._id },
    });
  };

  const renderTable = (
    items: Partnership[] | undefined,
    isLoading: boolean,
    loadMore: () => void,
  ) => (
    <div className="rounded-lg border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-border bg-secondary">
            <tr>
              <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                App Name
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
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-6 py-4 text-center">
                  <Loader2 className="animate-spin" />
                </td>
              </tr>
            ) : items && items.length > 0 ? (
              items.map((item) => (
                <tr
                  key={item._id}
                  className="cursor-pointer hover:bg-secondary/50"
                  onClick={() => handlePartnershipClick(item)}
                >
                  <td className="px-6 py-4 text-sm text-primary">
                    {item.app?.name || "Unknown App"}
                  </td>
                  <td className="px-6 py-4 text-sm text-primary">
                    {"startDate" in item
                      ? formatDate(new Date(item.startDate).toISOString())
                      : "-"}
                  </td>
                  <td className="px-6 py-4 text-sm text-primary">
                    {"endDate" in item
                      ? formatDate(new Date(item.endDate).toISOString())
                      : "-"}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    <span
                      className={cn("font-medium", getStatusColor(item.status))}
                    >
                      {item.status
                        .split("_")
                        .map(
                          (word: string) =>
                            word.charAt(0).toUpperCase() + word.slice(1),
                        )
                        .join(" ")}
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
                  No items found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {items && items.length > 0 && (
        <div className="flex justify-center p-4 border-t border-border">
          <Button
            variant="outline"
            onClick={() => loadMore()}
            disabled={isLoading}
          >
            Load More
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex justify-end">
          <Button
            onClick={() => navigate({ to: ApplyPartnershipRoute.fullPath })}
          >
            Apply for Partnership
          </Button>
        </div>

        <Tabs defaultValue="contracts" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-8">
            <TabsTrigger value="contracts">Active Contracts</TabsTrigger>
            <TabsTrigger value="applications">Applications</TabsTrigger>
          </TabsList>

          <TabsContent value="contracts" className="mt-0">
            {renderTable(contracts, contractsStatus === "LoadingMore", () =>
              loadMoreContracts(10),
            )}
          </TabsContent>

          <TabsContent value="applications" className="mt-0">
            {renderTable(
              applications,
              applicationsStatus === "LoadingMore",
              () => loadMoreApplications(10),
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

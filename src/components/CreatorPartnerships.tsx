import { Route as ApplyPartnershipRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.apply";
import { Button } from "@/components/ui/button";
import { Route as PartnershipIdRoute } from "@/routes/_app/_auth/partnerships/$partnershipId";
import { cn } from "@/utils/misc";
import { formatDate } from "@/utils/format";
import { mockApps } from "@/data/mockData";
import { useNavigate } from "@tanstack/react-router";

interface BasePartnership {
  appId: string;
  status: string;
  group?: string;
}

interface ActivePartnership extends BasePartnership {
  startDate: string;
  endDate: string;
  status: "active" | "paused";
}

interface PendingPartnership extends BasePartnership {
  dateApplied: string;
  status: "submitted" | "action_required";
}

interface ExpiredPartnership extends BasePartnership {
  startDate: string;
  endDate: string;
  status: "expired" | "rejected";
  rejectionReason?: string;
}

type Partnership = ActivePartnership | PendingPartnership | ExpiredPartnership;

// Mock data for partnerships
const mockPartnerships = {
  active: [
    {
      appId: mockApps[0].id, // HealthyFit (ID 1)
      startDate: "2024-01-01",
      endDate: "2024-12-31",
      status: "active",
    },
  ],
  pending: [
    {
      appId: mockApps[1].id, // GameStream (ID 2)
      dateApplied: "2024-03-01",
      status: "submitted",
    },
    {
      appId: mockApps[2].id, // TaskMaster (ID 3)
      dateApplied: "2024-03-10",
      status: "action_required",
    },
  ],
  expired: [
    {
      appId: mockApps[3].id, // PostPro (ID 4)
      startDate: "2023-01-01",
      endDate: "2023-12-31",
      status: "expired",
    },
    {
      appId: "6", // FitFlow (ID 6)
      startDate: "2024-02-01",
      endDate: "2024-02-29",
      status: "rejected",
      rejectionReason: "Content strategy does not align with our current needs",
    },
  ],
} as const;

export default function CreatorPartnerships() {
  const navigate = useNavigate();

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

  const getAppName = (appId: string) => {
    const app = mockApps.find((a) => a.id === appId);
    return app?.name || "Unknown App";
  };

  const handlePartnershipClick = (partnership: Partnership) => {
    navigate({
      to: PartnershipIdRoute.fullPath,
      params: { partnershipId: partnership.appId },
    });
  };

  // Combine all partnerships and sort them by status priority
  const allPartnerships: Partnership[] = [
    ...mockPartnerships.active.map((p) => ({ ...p, group: "Active" })),
    ...mockPartnerships.pending.map((p) => ({ ...p, group: "Pending" })),
    ...mockPartnerships.expired.map((p) => ({
      ...p,
      group: "Expired/Rejected",
    })),
  ];

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex justify-end">
          <Button
            onClick={() =>
              navigate({
                to: ApplyPartnershipRoute.fullPath,
              })
            }
          >
            Apply for Partnership
          </Button>
        </div>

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
                {allPartnerships.map((partnership, index) => (
                  <tr
                    key={index}
                    className="cursor-pointer hover:bg-secondary/50"
                    onClick={() => handlePartnershipClick(partnership)}
                  >
                    <td className="px-6 py-4 text-sm text-primary">
                      {getAppName(partnership.appId)}
                    </td>
                    <td className="px-6 py-4 text-sm text-primary">
                      {"startDate" in partnership
                        ? formatDate(partnership.startDate)
                        : "dateApplied" in partnership
                          ? formatDate(partnership.dateApplied)
                          : "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-primary">
                      {"endDate" in partnership
                        ? formatDate(partnership.endDate)
                        : "-"}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={cn(
                          "font-medium",
                          getStatusColor(partnership.status),
                        )}
                      >
                        {partnership.status
                          .split("_")
                          .map(
                            (word) =>
                              word.charAt(0).toUpperCase() + word.slice(1),
                          )
                          .join(" ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

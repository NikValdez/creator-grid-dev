import { ChevronLeft, Mail, Phone } from "lucide-react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizeable";
import {
  mockContractsByStatus,
  mockCreators,
  mockPosts,
} from "@/data/mockData";

import { Button } from "@/components/ui/button";
import { CreatorChat } from "@/components/CreatorChat";
import PlatformIcon from "@/components/PlatformIcon";
import { cn } from "@/utils/misc";
import { useState } from "react";

// Add types for the creator object
type Creator = {
  id: string;
  name: string;
  email: string;
  phone: string;
  bio: string;
  profilePicture: string;
  totalViews: number;
  followerCount: number;
  postCount: number;
  socialLinks: {
    youtube?: string;
    instagram?: string;
    tiktok?: string;
  };
  applicationMessage: string;
  applicationLinks: string[];
};

type ContractDetails = {
  startDate: number;
  endDate: number;
  currency: "usd" | "eur";
  requiredVideoCount: number;
  flatFeePerVideo?: number;
  perViewPayment?: number;
  minimumViewsRequiredPerVideo?: number;
  maximumPaymentCapPerVideo?: number;
};

// Mock data
const mockCreatorData: Partial<Creator> = {
  applicationMessage:
    "Hi! I'm excited to create content for your app. I have experience in creating engaging mobile app tutorials and reviews. My audience is primarily tech-savvy users aged 18-34, and I maintain an average of 50k views per video.",
  applicationLinks: [
    "https://youtu.be/unlisted-demo-video-1",
    "https://youtu.be/unlisted-demo-video-2",
    "https://youtu.be/unlisted-talking-head-video",
  ],
};

export const Route = createFileRoute("/_app/_auth/creators/$creatorId/")({
  component: CreatorProfile,
});

function CreatorProfile() {
  const { creatorId } = Route.useParams();
  const creator = {
    ...mockCreators.find((c) => c.id === creatorId),
    ...mockCreatorData,
  } as Creator | undefined;
  const creatorPosts = mockPosts.filter((p) => p.creatorId === creatorId);

  const [showContractForm, setShowContractForm] = useState(false);
  const [contractDetails, setContractDetails] = useState<ContractDetails>({
    startDate: Date.now(),
    endDate: Date.now() + 90 * 24 * 60 * 60 * 1000, // 90 days from now
    currency: "usd",
    requiredVideoCount: 1,
  });

  // Check if this specific creator has an active contract for this app
  const creatorContract = Object.entries(mockContractsByStatus).find(
    ([appId, contract]) => {
      const posts = creatorPosts.filter((p) => p.appId === appId);
      return posts.length > 0 && contract.status === "active";
    },
  );

  const hasActivePartnerships = Boolean(creatorContract);

  if (!creator) {
    return <div>Creator not found</div>;
  }

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const handleContractDetailsChange = (
    field: keyof ContractDetails,
    value: string | number,
  ) => {
    setContractDetails((prev) => ({
      ...prev,
      [field]:
        typeof value === "string" && field !== "currency"
          ? Number(value)
          : value,
    }));
  };

  const handleApplicationAction = (action: "approve" | "reject") => {
    if (action === "approve") {
      setShowContractForm(true);
    } else {
      // Handle rejection
      console.log("Application rejected");
    }
  };

  const handleContractSubmit = () => {
    console.log("Contract details:", contractDetails);
    // TODO: Handle contract submission
  };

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

  return (
    <div className="fixed inset-0 flex h-screen w-screen overflow-hidden">
      <ResizablePanelGroup direction="horizontal" className="h-full w-full">
        <ResizablePanel defaultSize={75} minSize={30}>
          <div className="h-full w-full overflow-y-auto bg-secondary px-6 py-8 dark:bg-black [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
            <div className="mx-auto flex w-full max-w-screen-xl flex-col gap-8">
              {/* Back Button */}
              <Button
                variant="ghost"
                className="flex w-fit items-center gap-2 text-primary/60 hover:text-primary"
                onClick={() => window.history.back()}
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>

              {/* Profile Header */}
              <div className="flex flex-col rounded-lg border border-border bg-card p-6 items-center">
                <div className="flex flex-col lg:flex-row items-start gap-8">
                  <img
                    src={creator.profilePicture}
                    alt={creator.name}
                    className="h-32 w-32 rounded-full shrink-0"
                  />
                  <div className="flex flex-col gap-4 min-w-[200px] flex-grow">
                    <div>
                      <h1 className="text-2xl font-bold text-primary">
                        {creator.name}
                      </h1>
                      <p className="mt-2 text-primary/60">{creator.bio}</p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6">
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-primary/60" />
                        <span className="text-sm text-primary break-all">
                          {creator.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-primary/60" />
                        <span className="text-sm text-primary">
                          {creator.phone}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      {creator.socialLinks.youtube && (
                        <a
                          href={creator.socialLinks.youtube}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-primary/60 hover:text-primary"
                        >
                          <PlatformIcon platform="youtube" />
                          <span className="text-sm">@creatorname</span>
                        </a>
                      )}
                      {creator.socialLinks.instagram && (
                        <a
                          href={creator.socialLinks.instagram}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-primary/60 hover:text-primary"
                        >
                          <PlatformIcon platform="instagram" />
                          <span className="text-sm">@creator.official</span>
                        </a>
                      )}
                      {creator.socialLinks.tiktok && (
                        <a
                          href={creator.socialLinks.tiktok}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-primary/60 hover:text-primary"
                        >
                          <PlatformIcon platform="tiktok" />
                          <span className="text-sm">@creator.tiktok</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-8 flex flex-col sm:flex-row sm:justify-center gap-6 sm:gap-12">
                  <div className="text-center">
                    <p className="text-xl sm:text-2xl font-bold text-primary">
                      {formatNumber(creator.totalViews)}
                    </p>
                    <p className="text-xs sm:text-sm text-primary/60">
                      Total Views
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xl sm:text-2xl font-bold text-primary">
                      {formatNumber(creator.followerCount)}
                    </p>
                    <p className="text-xs sm:text-sm text-primary/60">
                      Followers
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xl sm:text-2xl font-bold text-primary">
                      {creator.postCount}
                    </p>
                    <p className="text-xs sm:text-sm text-primary/60">Videos</p>
                  </div>
                </div>
              </div>

              {/* Applications Section - Only show if no active partnerships */}
              {!hasActivePartnerships && (
                <div className="rounded-lg border border-border bg-card">
                  <div className="border-b border-border p-6">
                    <h2 className="text-xl font-medium text-primary">
                      Application
                    </h2>
                  </div>
                  <div className="p-6">
                    <div className="mb-6">
                      <h3 className="mb-2 font-medium text-primary">Message</h3>
                      <p className="text-primary/60">
                        {creator.applicationMessage}
                      </p>
                    </div>

                    <div className="mb-6">
                      <h3 className="mb-2 font-medium text-primary">
                        Product Demo Videos
                      </h3>
                      <ul className="list-inside list-disc space-y-2">
                        {creator.applicationLinks
                          .slice(0, 2)
                          .map((link, index) => (
                            <li key={index}>
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 hover:text-blue-600"
                              >
                                {link}
                              </a>
                            </li>
                          ))}
                      </ul>
                    </div>

                    <div className="mb-6">
                      <h3 className="mb-2 font-medium text-primary">
                        Talking Head Video
                      </h3>
                      <ul className="list-inside list-disc space-y-2">
                        {creator.applicationLinks
                          .slice(2, 3)
                          .map((link, index) => (
                            <li key={index}>
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 hover:text-blue-600"
                              >
                                {link}
                              </a>
                            </li>
                          ))}
                      </ul>
                    </div>

                    <div className="flex gap-4">
                      <Button
                        onClick={() => handleApplicationAction("approve")}
                        disabled={showContractForm}
                      >
                        Set Terms
                      </Button>
                      <Button
                        onClick={() => handleApplicationAction("reject")}
                        variant="destructive"
                        disabled={showContractForm}
                      >
                        Reject Application
                      </Button>
                    </div>

                    {showContractForm && (
                      <div className="mt-8 rounded-lg border border-border p-6">
                        <h3 className="mb-6 text-lg font-medium text-primary">
                          Contract Details
                        </h3>
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Start Date
                            </label>
                            <input
                              type="date"
                              value={
                                new Date(contractDetails.startDate)
                                  .toISOString()
                                  .split("T")[0]
                              }
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "startDate",
                                  new Date(e.target.value).getTime(),
                                )
                              }
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              End Date
                            </label>
                            <input
                              type="date"
                              value={
                                new Date(contractDetails.endDate)
                                  .toISOString()
                                  .split("T")[0]
                              }
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "endDate",
                                  new Date(e.target.value).getTime(),
                                )
                              }
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Currency
                            </label>
                            <select
                              value={contractDetails.currency}
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "currency",
                                  e.target.value,
                                )
                              }
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            >
                              <option value="usd">USD</option>
                              <option value="eur">EUR</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Required Video Count
                            </label>
                            <input
                              type="number"
                              value={contractDetails.requiredVideoCount}
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "requiredVideoCount",
                                  e.target.value,
                                )
                              }
                              min="1"
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Flat Fee Per Video
                            </label>
                            <input
                              type="number"
                              value={contractDetails.flatFeePerVideo || ""}
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "flatFeePerVideo",
                                  e.target.value,
                                )
                              }
                              min="0"
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Payment Per View
                            </label>
                            <input
                              type="number"
                              value={contractDetails.perViewPayment || ""}
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "perViewPayment",
                                  e.target.value,
                                )
                              }
                              min="0"
                              step="0.01"
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Minimum Views Required Per Video
                            </label>
                            <input
                              type="number"
                              value={
                                contractDetails.minimumViewsRequiredPerVideo ||
                                ""
                              }
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "minimumViewsRequiredPerVideo",
                                  e.target.value,
                                )
                              }
                              min="0"
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-primary/60">
                              Maximum Payment Cap Per Video
                            </label>
                            <input
                              type="number"
                              value={
                                contractDetails.maximumPaymentCapPerVideo || ""
                              }
                              onChange={(e) =>
                                handleContractDetailsChange(
                                  "maximumPaymentCapPerVideo",
                                  e.target.value,
                                )
                              }
                              min="0"
                              className="mt-1 block w-full rounded-md border border-border bg-secondary px-3 py-2"
                            />
                          </div>
                        </div>
                        <div className="mt-6 flex justify-end gap-4">
                          <Button
                            variant="outline"
                            onClick={() => setShowContractForm(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={handleContractSubmit}
                            variant="success"
                          >
                            Start Partnership
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Partnerships Section */}
              <div className="rounded-lg border border-border bg-card">
                <div className="border-b border-border p-6">
                  <h2 className="text-xl font-medium text-primary">
                    Partnerships
                  </h2>
                </div>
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
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Total Posts
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Total Views
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {Object.entries(mockContractsByStatus).map(
                        ([id, contract]) => {
                          const posts = creatorPosts.filter(
                            (p) => p.appId === id,
                          );
                          const totalViews = posts.reduce(
                            (sum, post) => sum + post.views,
                            0,
                          );

                          if (posts.length === 0) return null;

                          return (
                            <tr
                              key={id}
                              className="cursor-pointer hover:bg-secondary/50 transition-colors"
                            >
                              <Link
                                to="/partnerships/$partnershipId"
                                params={{ partnershipId: id }}
                                className="contents"
                              >
                                <td className="px-6 py-4 text-sm text-primary">
                                  {mockPosts
                                    .find((p) => p.appId === id)
                                    ?.title.split(" with ")[1] || "Unknown App"}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {contract.timeline?.[0]?.date
                                    ? formatDate(contract.timeline[0].date)
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {contract.timeline?.[1]?.date
                                    ? formatDate(contract.timeline[1].date)
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={cn(
                                      "font-medium",
                                      getStatusColor(contract.status),
                                    )}
                                  >
                                    {contract.status.charAt(0).toUpperCase() +
                                      contract.status.slice(1)}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-right text-sm text-primary">
                                  {posts.length}
                                </td>
                                <td className="px-6 py-4 text-right text-sm text-primary">
                                  {formatNumber(totalViews)}
                                </td>
                              </Link>
                            </tr>
                          );
                        },
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={25} minSize={20}>
          <CreatorChat creatorId={creatorId} creatorName={creator?.name} />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

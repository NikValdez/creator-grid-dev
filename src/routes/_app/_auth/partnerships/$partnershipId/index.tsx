import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  Link as LinkIcon,
  Mail,
  Phone,
  Upload,
} from "lucide-react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mockApps, mockContractsByStatus } from "@/data/mockData";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CreatorChat } from "@/components/CreatorChat";
import { PayoutCalculator } from "@/components/PayoutCalculator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/utils/misc";
import siteConfig from "~/site.config";
import { useAccount } from "@/state/useAccount";

type ContractStatus =
  | "active"
  | "pending"
  | "expired"
  | "paused"
  | "action_required"
  | "draft"
  | "rejected";

interface Document {
  name: string;
  url: string;
  uploadedDate: string;
}

interface Timeline {
  date: string;
  event: string;
  status: "completed" | "pending" | "upcoming";
}

interface ContractTerms {
  flatFeePerVideo: number;
  perViewPayment: number;
  minimumViewsRequiredPerVideo: number;
  maximumPaymentCapPerVideo: number;
  territoryRights: string;
}

interface Deliverables {
  requiredVideoCount: number;
  platforms: string[];
}

interface FounderContact {
  name: string;
  email: string;
  phone: string;
}

interface CreatorContact {
  name: string;
  email: string;
  phone: string;
}

interface MinimalCreator {
  id: string;
  name: string;
  profilePicture: string;
}

interface MonthPerformance {
  videosPosted: number;
  totalViews: number;
  totalEarnings: number;
}

interface CurrentMonthPerformance extends MonthPerformance {
  remainingVideos: number;
}

interface PreviousMonthPerformance extends MonthPerformance {
  month: string;
}

interface Performance {
  currentMonth: CurrentMonthPerformance;
  previousMonths: PreviousMonthPerformance[];
}

interface ActionRequired {
  type: "signature" | "content_brief";
  message: string;
  documents?: Document[];
  form?: {
    type: "text";
    placeholder: string;
  };
}

interface Contract {
  status: ContractStatus;
  contractTerms: ContractTerms;
  deliverables: Deliverables;
  documents?: Document[];
  timeline?: Timeline[];
  founderContact: FounderContact;
  creatorContact: CreatorContact;
  creator: MinimalCreator;
  performance?: Performance;
  actionRequired?: ActionRequired;
  rejectionReason?: string;
}

// Move formatDate to module scope
const formatDate = (dateString: string) => {
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

// Move formatCurrency to module scope
const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
};

// Component to render action required content
function ActionRequiredContent({ contract }: { contract: Contract }) {
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [textInput, setTextInput] = useState("");

  console.log(fileToUpload);

  if (!contract.actionRequired) return null;

  const { type, message, documents, form } = contract.actionRequired;

  return (
    <Card className="col-span-2">
      <div className="p-6">
        <h2 className="text-lg font-medium text-primary">Action Required</h2>
        <p className="mt-2 text-sm text-primary/60">{message}</p>

        <div className="mt-4">
          {type === "signature" && documents && (
            <div className="space-y-4">
              {documents.map((doc: Document, index: number) => (
                <div
                  key={index}
                  className="flex items-center justify-between rounded-lg border p-4"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-primary/60" />
                    <div>
                      <p className="text-sm font-medium text-primary">
                        {doc.name}
                      </p>
                      <p className="text-xs text-primary/60">
                        Uploaded {formatDate(doc.uploadedDate)}
                      </p>
                    </div>
                  </div>
                  <Button>Sign Document</Button>
                </div>
              ))}
            </div>
          )}

          {type === "content_brief" && form && (
            <div className="space-y-4">
              {form.type === "text" ? (
                <Textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={form.placeholder}
                  className="min-h-[200px]"
                />
              ) : (
                <div className="flex items-center justify-center rounded-lg border border-dashed p-6">
                  <div className="text-center">
                    <Upload className="mx-auto h-12 w-12 text-primary/20" />
                    <p className="mt-2 text-sm text-primary/60">
                      Drag and drop your file here, or click to browse
                    </p>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) =>
                        setFileToUpload(e.target.files?.[0] || null)
                      }
                    />
                  </div>
                </div>
              )}
              <Button className="w-full">Submit</Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

export const Route = createFileRoute(
  "/_app/_auth/partnerships/$partnershipId/",
)({
  component: PartnershipDetails,
  beforeLoad: () => ({
    title: `${siteConfig.siteTitle} - Partnership Details`,
    headerTitle: "Partnership Details",
    headerDescription: "View and manage partnership details.",
  }),
});

function PartnershipDetails() {
  const [activeTab, setActiveTab] = useState("overview");
  const { partnershipId } = Route.useParams();
  const { appId, creatorId } = useAccount();

  const app = useMemo(
    () => mockApps.find((app) => app.id === partnershipId),
    [partnershipId],
  );

  const contract = useMemo(
    () => mockContractsByStatus[partnershipId] || mockContractsByStatus["1"],
    [partnershipId],
  );

  if (!app || !partnershipId) {
    return <div>Partnership not found</div>;
  }

  const renderMainContent = () => {
    if (contract.status === "pending") {
      return (
        <Card className="col-span-2">
          <div className="flex flex-col items-center justify-center p-12">
            <h2 className="text-lg font-medium text-primary">
              Partnership Pending
            </h2>
            <p className="mt-2 text-center text-sm text-primary/60">
              Your partnership is currently under review. We'll notify you once
              it's approved.
            </p>
          </div>
        </Card>
      );
    }

    if (contract.status === "rejected") {
      return (
        <Card className="col-span-2">
          <div className="flex flex-col items-center justify-center p-12 h-full">
            <h2 className="text-lg font-medium text-primary">
              Partnership Application Rejected
            </h2>
            <p className="mt-2 text-center text-sm text-primary/60">
              {contract.rejectionReason ||
                "Your application was not approved at this time."}
            </p>
            <Button className="mt-4" variant="outline">
              Apply Again
            </Button>
          </div>
        </Card>
      );
    }

    if (contract.status === "expired") {
      return (
        <div className="col-span-2 space-y-6">
          <Card>
            <div className="flex items-center justify-between p-6">
              <div className="space-y-2">
                <h2 className="text-lg font-medium text-primary">
                  Partnership Expired
                </h2>
                <p className="text-sm text-primary/60">
                  This partnership has ended. View your historical performance
                  below or contact the app owner to renew.
                </p>
              </div>
              <Button variant="outline">Contact to Renew</Button>
            </div>
          </Card>

          {/* Show historical data for expired partnerships */}
          <Card className="divide-y divide-border">
            <div className="p-6">
              <h2 className="text-lg font-medium text-primary">
                Previous Contract Terms
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-primary/60">Flat Fee Per Video</p>
                  <p className="text-sm font-medium text-primary">
                    {formatCurrency(contract.contractTerms.flatFeePerVideo)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-primary/60">Per View Payment</p>
                  <p className="text-sm font-medium text-primary">
                    {formatCurrency(contract.contractTerms.perViewPayment)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-primary/60">
                    Minimum Views Required
                  </p>
                  <p className="text-sm font-medium text-primary">
                    {contract.contractTerms.minimumViewsRequiredPerVideo.toLocaleString()}{" "}
                    views
                  </p>
                </div>
                <div>
                  <p className="text-sm text-primary/60">Maximum Payment Cap</p>
                  <p className="text-sm font-medium text-primary">
                    {formatCurrency(
                      contract.contractTerms.maximumPaymentCapPerVideo,
                    )}{" "}
                    per video
                  </p>
                </div>
              </div>
            </div>
            {contract.deliverables && (
              <div className="p-6">
                <h2 className="text-lg font-medium text-primary">
                  Previous Deliverables
                </h2>
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg bg-secondary p-4">
                    <p className="font-medium text-primary">
                      {contract.deliverables.requiredVideoCount} videos per
                      month
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {contract.deliverables.platforms.map((platform) => (
                        <span
                          key={platform}
                          className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary"
                        >
                          {platform}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {contract.performance && (
              <div className="p-6">
                <h2 className="text-lg font-medium text-primary">
                  Historical Performance
                </h2>
                <div className="mt-4 space-y-4">
                  {contract.performance.previousMonths.map((month, index) => (
                    <div key={index} className="rounded-lg bg-secondary p-4">
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-primary">
                          {month.month}
                        </p>
                        <p className="text-sm text-primary/60">
                          {month.videosPosted}/
                          {contract.deliverables.requiredVideoCount} videos
                        </p>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-primary/60">Total Views</p>
                          <p className="text-lg font-medium text-primary">
                            {month.totalViews.toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-primary/60">
                            Total Earnings
                          </p>
                          <p className="text-lg font-medium text-primary">
                            {formatCurrency(month.totalEarnings)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      );
    }

    if (contract.status === "action_required") {
      return <ActionRequiredContent contract={contract} />;
    }

    // For active contracts, show the regular content
    return (
      <Card className="col-span-2 divide-y divide-border">
        <div className="p-6">
          <h2 className="text-lg font-medium text-primary">Contract Terms</h2>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-primary/60">Flat Fee Per Video</p>
              <p className="text-sm font-medium text-primary">
                {formatCurrency(contract.contractTerms.flatFeePerVideo)}
              </p>
            </div>
            <div>
              <p className="text-sm text-primary/60">Per View Payment</p>
              <p className="text-sm font-medium text-primary">
                {formatCurrency(contract.contractTerms.perViewPayment)}
              </p>
            </div>
            <div>
              <p className="text-sm text-primary/60">Minimum Views Required</p>
              <p className="text-sm font-medium text-primary">
                {contract.contractTerms.minimumViewsRequiredPerVideo.toLocaleString()}{" "}
                views
              </p>
            </div>
            <div>
              <p className="text-sm text-primary/60">Maximum Payment Cap</p>
              <p className="text-sm font-medium text-primary">
                {formatCurrency(
                  contract.contractTerms.maximumPaymentCapPerVideo,
                )}{" "}
                per video
              </p>
            </div>
          </div>

          <div className="mt-6">
            <PayoutCalculator
              flatFeePerVideo={contract.contractTerms.flatFeePerVideo}
              perViewPayment={contract.contractTerms.perViewPayment}
              minimumViewsRequired={
                contract.contractTerms.minimumViewsRequiredPerVideo
              }
              maximumPaymentCap={
                contract.contractTerms.maximumPaymentCapPerVideo
              }
            />
          </div>
        </div>

        {contract.deliverables && (
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">Deliverables</h2>
            <div className="mt-4 space-y-4">
              <div className="rounded-lg bg-secondary p-4">
                <p className="font-medium text-primary">
                  {contract.deliverables.requiredVideoCount} videos per month
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {contract.deliverables.platforms.map((platform) => (
                    <span
                      key={platform}
                      className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary"
                    >
                      {platform}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {contract.timeline && (
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">
              Contract Timeline
            </h2>
            <div className="mt-4 space-y-4">
              {contract.timeline.map((event, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 rounded-lg bg-secondary p-4"
                >
                  <Calendar className="h-5 w-5 text-primary/60" />
                  <div>
                    <p className="font-medium text-primary">{event.event}</p>
                    <p className="text-sm text-primary/60">
                      {formatDate(event.date)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "ml-auto rounded-full px-3 py-1 text-xs",
                      event.status === "completed"
                        ? "bg-green-500/10 text-green-500"
                        : event.status === "upcoming"
                          ? "bg-blue-500/10 text-blue-500"
                          : "bg-primary/10 text-primary",
                    )}
                  >
                    {event.status.charAt(0).toUpperCase() +
                      event.status.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => window.history.back()}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex flex-col">
              <div className="flex items-center gap-3">
                <div
                  className="h-6 w-6 text-primary"
                  dangerouslySetInnerHTML={{ __html: app.logo }}
                />
                <h1 className="text-2xl font-semibold text-primary">
                  {app.name} Partnership
                </h1>
              </div>
            </div>
          </div>
          <span
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium",
              contract.status === "active"
                ? "bg-green-500/10 text-green-500"
                : contract.status === "draft"
                  ? "bg-yellow-500/10 text-yellow-500"
                  : contract.status === "pending"
                    ? "bg-blue-500/10 text-blue-500"
                    : contract.status === "expired"
                      ? "bg-gray-500/10 text-gray-500"
                      : contract.status === "action_required"
                        ? "bg-orange-500/10 text-orange-500"
                        : "bg-red-500/10 text-red-500",
            )}
          >
            {contract.status === "action_required"
              ? "Action Required"
              : contract.status.charAt(0).toUpperCase() +
                contract.status.slice(1)}
          </span>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {contract.status === "active" && contract.performance && (
              <TabsTrigger value="performance">Performance</TabsTrigger>
            )}
            <TabsTrigger value="chat" className="relative">
              Chat
              <span className="absolute -right-2 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-medium text-primary-foreground">
                3
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {renderMainContent()}

              {/* Sidebar */}
              <div className="space-y-6">
                {appId && (
                  <Card>
                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-medium text-primary">
                          Actions
                        </h2>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button className="w-full" onClick={() => {}}>
                          <Upload className="h-4 w-4 mr-2" />
                          Upload Files
                        </Button>
                        {contract.status === "active" && (
                          <Button
                            variant="destructive"
                            className="w-full"
                            onClick={() => {}}
                          >
                            Terminate Contract
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                )}

                {contract.documents && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Documents
                      </h2>
                      <div className="mt-4 space-y-4">
                        {contract.documents.map((doc, index) => (
                          <div
                            key={index}
                            className="flex items-center gap-3 rounded-lg bg-secondary p-3"
                          >
                            <FileText className="h-5 w-5 text-primary/60" />
                            <div className="flex-1 truncate">
                              <p className="truncate text-sm font-medium text-primary">
                                {doc.name}
                              </p>
                              <p className="text-xs text-primary/60">
                                Uploaded {formatDate(doc.uploadedDate)}
                              </p>
                            </div>
                            <Button variant="ghost" size="icon" asChild>
                              <Link to={doc.url} target="_blank">
                                <LinkIcon className="h-4 w-4" />
                              </Link>
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                )}

                {appId && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Creator
                      </h2>
                      <div className="mt-4">
                        <Button
                          variant="ghost"
                          className="w-full justify-between"
                          asChild
                        >
                          <Link to={`/creators/${contract.creator.id}`}>
                            <div className="flex items-center gap-3">
                              <img
                                src={contract.creator.profilePicture}
                                alt={contract.creator.name}
                                className="h-8 w-8 rounded-full"
                              />
                              <span className="text-sm font-medium">
                                {contract.creator.name}
                              </span>
                            </div>
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}

                {creatorId && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Contact
                      </h2>
                      <div className="mt-4 grid grid-cols-1 gap-4">
                        <div className="rounded-lg bg-secondary p-4">
                          <p className="text-sm text-primary/60">Name</p>
                          <p className="text-sm font-medium text-primary">
                            {contract.founderContact.name}
                          </p>
                        </div>
                        <div className="rounded-lg bg-secondary p-4">
                          <p className="text-sm text-primary/60">Email</p>
                          <p className="flex items-center gap-2 text-sm font-medium text-primary">
                            <Mail className="h-4 w-4" />
                            {contract.founderContact.email}
                          </p>
                        </div>
                        <div className="rounded-lg bg-secondary p-4">
                          <p className="text-sm text-primary/60">Phone</p>
                          <p className="flex items-center gap-2 text-sm font-medium text-primary">
                            <Phone className="h-4 w-4" />
                            {contract.founderContact.phone}
                          </p>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          {contract.status === "active" && contract.performance && (
            <TabsContent value="performance">
              <div className="grid gap-6">
                <Card>
                  <div className="p-6">
                    <h2 className="text-lg font-medium text-primary">
                      Current Month Performance
                    </h2>
                    <div className="mt-4 grid grid-cols-4 gap-4">
                      <div className="rounded-lg bg-secondary p-4">
                        <p className="text-sm text-primary/60">Videos Posted</p>
                        <p className="text-2xl font-medium text-primary">
                          {contract.performance.currentMonth.videosPosted}/
                          {contract.deliverables.requiredVideoCount}
                        </p>
                        <p className="text-xs text-primary/60">
                          {contract.performance.currentMonth.remainingVideos}{" "}
                          remaining
                        </p>
                      </div>
                      <div className="rounded-lg bg-secondary p-4">
                        <p className="text-sm text-primary/60">Total Views</p>
                        <p className="text-2xl font-medium text-primary">
                          {contract.performance.currentMonth.totalViews.toLocaleString()}
                        </p>
                      </div>
                      <div className="rounded-lg bg-secondary p-4">
                        <p className="text-sm text-primary/60">
                          Total Earnings
                        </p>
                        <p className="text-2xl font-medium text-primary">
                          {formatCurrency(
                            contract.performance.currentMonth.totalEarnings,
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg bg-secondary p-4">
                        <p className="text-sm text-primary/60">
                          Avg. Earnings/Video
                        </p>
                        <p className="text-2xl font-medium text-primary">
                          {formatCurrency(
                            contract.performance.currentMonth.totalEarnings /
                              contract.performance.currentMonth.videosPosted,
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="p-6">
                    <h2 className="text-lg font-medium text-primary">
                      Previous Months
                    </h2>
                    <div className="mt-4 space-y-4">
                      {contract.performance.previousMonths.map(
                        (month, index) => (
                          <div
                            key={index}
                            className="rounded-lg bg-secondary p-4"
                          >
                            <div className="flex items-center justify-between">
                              <p className="font-medium text-primary">
                                {month.month}
                              </p>
                              <p className="text-sm text-primary/60">
                                {month.videosPosted}/
                                {contract.deliverables.requiredVideoCount}{" "}
                                videos
                              </p>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-4">
                              <div>
                                <p className="text-sm text-primary/60">
                                  Total Views
                                </p>
                                <p className="text-lg font-medium text-primary">
                                  {month.totalViews.toLocaleString()}
                                </p>
                              </div>
                              <div>
                                <p className="text-sm text-primary/60">
                                  Total Earnings
                                </p>
                                <p className="text-lg font-medium text-primary">
                                  {formatCurrency(month.totalEarnings)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            </TabsContent>
          )}

          <TabsContent value="chat" className="h-[calc(100vh-12rem)]">
            <Card className="h-full">
              <CreatorChat
                creatorId={contract.creator.id}
                creatorName={contract.creator.name}
                className="h-full rounded-lg"
              />
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

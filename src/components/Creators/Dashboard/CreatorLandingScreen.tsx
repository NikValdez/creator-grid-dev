import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import CreatorAffiliateCoupons from "./CreatorAffiliateCoupons";
import { Doc } from "@cvx/_generated/dataModel";
import { NewPostDialog } from "./NewPostDialog";
import { Sparkles } from "lucide-react";
import { User } from "~/types";
import leftImageTemplate from "@/assets/leftImageTemplate.png";
import rightImageTemplate from "@/assets/rightImageTemplate.png";
import { useNavigate } from "@tanstack/react-router";

interface CreatorLandingScreenProps {
  campaign?: Partial<Doc<"campaigns">>;
  app?: {
    name: string;
    logo?: string;
  };
  contract?: Partial<Doc<"creatorContracts">>;
  user?: User | null | undefined;
  refetchDashboardData?: () => void;
}

export default function CreatorLandingScreen({
  campaign,
  contract,
  user,
  refetchDashboardData,
}: CreatorLandingScreenProps) {
  const navigate = useNavigate();

  const handleGetStarted = () => {
    navigate({
      to: "/dashboard",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        create: true,
      }),
    });
  };

  const handleCampaignGuidelines = () => {
    navigate({
      to: "/dashboard/partnerships/apply",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        selectedCampaignId: campaign?._id,
      }),
    });
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 pb-6 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col">
        {/* Header Section */}
        <div className="flex justify-end items-center gap-2 relative bottom-28">
          <div className="flex items-center gap-4">
            <Button
              variant="link"
              onClick={handleCampaignGuidelines}
              className="text-primary underline decoration-orange-500"
            >
              Campaign guidelines & rules
            </Button>
            <NewPostDialog
              campaign={campaign}
              contract={contract}
              refetchDashboardData={refetchDashboardData || (() => {})}
              user={user}
            />
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col items-center justify-center">
          {/* Main Heading in Center */}
          <div className="text-center mb-8">
            <h2 className="text-4xl font-extrabold text-primary">
              Create your first post in{" "}
              <span className="text-primary underline decoration-orange-500">
                minutes
              </span>
            </h2>
          </div>

          {/* Affiliate Coupons Section */}
          {user?.creator && (
            <div className="w-full max-w-4xl mb-6 flex justify-center">
              <CreatorAffiliateCoupons creatorId={user.creator._id} />
            </div>
          )}

          {/* Earnings Calculator */}
          {/* <Card className="p-6 max-w-md mb-8">
            <h3 className="text-lg font-semibold text-primary mb-4">
              Earnings Calculator
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-primary/60 mb-2 block">
                  Views
                </label>
                <Slider
                  value={[views]}
                  onValueChange={handleViewsChange}
                  max={1000000}
                  min={1000}
                  step={1000}
                  className="w-full"
                />
                <div className="flex justify-between items-center mt-2">
                  <span className="text-sm text-primary/60">Views</span>
                  <span className="text-lg font-bold text-primary">
                    {formatNumber(views)}
                  </span>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-primary/60 mb-2 block">
                  Potential Earnings
                </label>
                <div className="text-2xl font-bold text-green-600">
                  {formatCurrency(potentialEarnings)}
                </div>
                {campaign?.predefinedCpm && (
                  <p className="text-xs text-primary/60 mt-1">
                    Based on ${campaign.predefinedCpm} CPM
                  </p>
                )}
              </div>
            </div>
          </Card> */}

          {/* Template Card Section */}
          <Card className="w-full max-w-4xl border-2 border-orange-500 p-8">
            <div className="text-center space-y-6">
              {/* Phone Mockups with Template Heading Between */}
              <div className="flex justify-center items-center gap-8">
                {/* Left Phone Cluster */}
                <div className="flex -space-x-4">
                  <img
                    src={leftImageTemplate}
                    alt="Left template examples"
                    className="w-48 h-48 object-cover rounded-lg"
                  />
                </div>

                {/* Template Heading Between Images */}
                <div className="text-center">
                  <h3 className="text-3xl font-extrabold text-primary">
                    Start with a template
                  </h3>
                </div>

                {/* Right Phone Cluster */}
                <div className="flex -space-x-4">
                  <img
                    src={rightImageTemplate}
                    alt="Right template examples"
                    className="w-48 h-48 object-cover rounded-lg"
                  />
                </div>
              </div>

              {/* CTA Button */}
              <Button
                onClick={handleGetStarted}
                className="bg-orange-500 hover:bg-orange-600 text-white text-lg px-8 py-4 rounded-lg"
              >
                <Sparkles className="w-5 h-5 mr-2" />
                Get started in minutes
              </Button>

              <p className="text-sm text-primary/60">&lt;5 minutes</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

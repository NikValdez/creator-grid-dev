import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { useState } from "react";

interface PayoutCalculatorProps {
  flatFeePerVideo: number;
  cpm: number;
  minimumViewsRequired: number;
  maximumPaymentCap: number;
}

export function PayoutCalculator({
  flatFeePerVideo,
  cpm,
  minimumViewsRequired,
  maximumPaymentCap,
}: PayoutCalculatorProps) {
  const [views, setViews] = useState([minimumViewsRequired]);

  const calculatePayout = (viewCount: number) => {
    const viewsBasedPayout = (viewCount * cpm) / 1000;
    const totalPayout = flatFeePerVideo + viewsBasedPayout;
    return Math.min(totalPayout, maximumPaymentCap);
  };

  const currentPayout = calculatePayout(views[0]);
  const formattedViews = views[0].toLocaleString();
  const formattedPayout = currentPayout.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

  return (
    <Card className="p-6">
      <h3 className="text-lg font-medium text-primary mb-4">
        Expected Payout Calculator (Per Video Posted)
      </h3>
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-primary/60">
            <span>Views</span>
            <span>{formattedViews}</span>
          </div>
          <Slider
            value={views}
            onValueChange={setViews}
            min={minimumViewsRequired}
            max={Math.max(minimumViewsRequired * 10, 1000000)}
            step={1000}
            className="w-full"
          />
        </div>

        <div className="space-y-4">
          <div className="flex justify-between items-baseline">
            <span className="text-sm text-primary/60">
              Estimated Payout (Per Video)
            </span>
            <span className="text-2xl font-semibold text-primary">
              {formattedPayout}
            </span>
          </div>

          <div className="space-y-2 text-sm text-primary/60">
            <div className="flex justify-between">
              <span>Base Payment</span>
              <span>
                {flatFeePerVideo.toLocaleString("en-US", {
                  style: "currency",
                  currency: "USD",
                })}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Views Payment</span>
              <span>
                {(currentPayout - flatFeePerVideo).toLocaleString("en-US", {
                  style: "currency",
                  currency: "USD",
                })}
              </span>
            </div>
            {currentPayout === maximumPaymentCap && (
              <div className="text-xs text-primary/40 mt-2">
                * Maximum payment cap reached
              </div>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

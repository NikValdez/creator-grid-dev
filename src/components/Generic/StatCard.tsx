import { Card } from "@/components/ui/card";
import { ReactNode } from "react";
import { cn } from "@/utils/misc";

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string | ReactNode;
  icon?: ReactNode;
  logo?: string;
  backgroundColor?: string;
}

const StatCard = ({
  title,
  value,
  subtitle,
  icon,
  logo,
  backgroundColor,
}: StatCardProps) => {
  return (
    <Card
      className={cn(
        "p-6 flex flex-col justify-between h-full",
        backgroundColor,
      )}
    >
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-primary/60">{title}</h3>
          <div className="flex items-center gap-2">
            {logo && (
              <img
                src={logo}
                alt="App logo"
                className="h-6 w-6 rounded-full object-cover"
              />
            )}
            {icon}
          </div>
        </div>
        <p className="mt-2 text-3xl font-semibold text-primary">{value}</p>
      </div>
      <div className="mt-auto pt-1 text-sm text-primary/60">{subtitle}</div>
    </Card>
  );
};

export default StatCard;

import { Card } from "@/components/ui/card";
import { ReactNode } from "react";
import { cn } from "@/utils/misc";

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string | ReactNode;
  icon?: ReactNode;
  backgroundColor?: string;
}

const StatCard = ({
  title,
  value,
  subtitle,
  icon,
  backgroundColor,
}: StatCardProps) => {
  return (
    <Card className={cn("p-6", backgroundColor)}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">{title}</h3>
        {icon}
      </div>
      <p className="mt-2 text-3xl font-semibold text-primary">{value}</p>
      <div className="mt-1 text-sm text-primary/60">{subtitle}</div>
    </Card>
  );
};

export default StatCard;

import { Card } from "@/components/ui/card";
import { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string | ReactNode;
  icon?: ReactNode;
}

const StatCard = ({ title, value, subtitle, icon }: StatCardProps) => {
  return (
    <Card className="p-6">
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

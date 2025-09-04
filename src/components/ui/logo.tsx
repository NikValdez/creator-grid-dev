import { cn } from "@/utils/misc";

interface LogoProps {
  width?: number;
  height?: number;
  className?: string;
  [key: string]: unknown | undefined;
}

export function Logo({ width, height, className, ...args }: LogoProps) {
  return (
    <img
      {...args}
      src="/src/assets/logo.png"
      width={width ?? 40}
      height={height ?? 40}
      className={cn(className)}
      alt="Logo"
    />
  );
}

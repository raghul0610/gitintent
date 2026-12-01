import type { ButtonProps } from "./button";
import { Button } from "./button";
import { Icon, type IconName } from "./icon";

interface IconButtonProps extends Omit<ButtonProps, "children"> {
  icon: IconName;
  label: string;
}

export function IconButton({ icon, label, size = "md", className = "", ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      size={size}
      variant={props.variant ?? "ghost"}
      className={`aspect-square !px-0 ${className}`}
      aria-label={label}
      title={label}
    >
      <Icon name={icon} />
    </Button>
  );
}

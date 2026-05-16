import { clsx } from "clsx";

type ErrorCalloutProps = {
  title?: string;
  message: string;
  variant?: "error" | "warning" | "info";
  className?: string;
};

const variantStyles = {
  error: "border-error/30 bg-error/5 text-error",
  warning: "border-amber-500/30 bg-amber-50 text-amber-700",
  info: "border-monad-cyan/30 bg-monad-cyan/5 text-monad-purple",
};

const variantDotStyles = {
  error: "bg-error",
  warning: "bg-amber-500",
  info: "bg-monad-cyan",
};

export function ErrorCallout({
  title,
  message,
  variant = "error",
  className,
}: ErrorCalloutProps) {
  return (
    <div
      role="alert"
      className={clsx(
        "rounded-lg border px-4 py-3 text-sm",
        variantStyles[variant],
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${variantDotStyles[variant]}`} aria-hidden="true" />
        <div>
          {title && <p className="font-semibold">{title}</p>}
          <p className={title ? "mt-0.5 text-text-secondary" : ""}>{message}</p>
        </div>
      </div>
    </div>
  );
}
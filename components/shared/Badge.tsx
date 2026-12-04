export function Badge({
  children,
  className = "bg-slate-100 text-slate-600",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={`inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs ${className}`}>
      {children}
    </span>
  );
}

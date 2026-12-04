export function Badge({
  children,
  className = "bg-surface-strong text-ink",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {children}
    </span>
  );
}

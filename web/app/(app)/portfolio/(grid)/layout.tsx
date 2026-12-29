export default function PortfolioLayout({
  children,
}: LayoutProps<"/portfolio">) {
  return <div className="min-w-0 space-y-4">{children}</div>;
}

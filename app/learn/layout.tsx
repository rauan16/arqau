import LearnHeader from "@/components/app/learn/LearnHeader";

/** Open to everyone and independent of the backend, so it works while the server is asleep. */
export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-ui="app" data-landing className="flex min-h-dvh flex-col bg-canvas text-ink">
      <LearnHeader />
      <main className="flex-1">{children}</main>
    </div>
  );
}

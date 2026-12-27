import { AuthHeader } from "@/components/app/auth/AuthFrame";

/** Open to everyone and independent of the backend, so it works while the server is asleep. */
export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-ui="app" className="flex min-h-dvh flex-col bg-canvas text-ink">
      <div className="print:hidden"><AuthHeader /></div>
      <main className="flex-1 px-5 py-8 sm:px-8 sm:py-12"><div className="mx-auto max-w-3xl">{children}</div></main>
    </div>
  );
}

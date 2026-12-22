import RequireAuth from "@/components/app/RequireAuth";

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}

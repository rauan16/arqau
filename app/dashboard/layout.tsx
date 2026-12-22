import AppShell from "@/components/app/AppShell";
import RequireAuth from "@/components/app/RequireAuth";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth><AppShell>{children}</AppShell></RequireAuth>;
}

import AppShell from "@/components/app/AppShell";
import RequireAuth from "@/components/app/RequireAuth";
import { CompanyProvider } from "@/lib/company-context";

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth><CompanyProvider><AppShell>{children}</AppShell></CompanyProvider></RequireAuth>;
}

import RequireAuth from "@/components/app/RequireAuth";

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}

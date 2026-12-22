import { Suspense } from "react";
import { AuthPage } from "@/components/app/EntryFlows";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AuthPage mode="signup" />
    </Suspense>
  );
}

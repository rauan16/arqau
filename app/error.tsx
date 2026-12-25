"use client";

import { useEffect } from "react";
import ProblemPage from "@/components/app/ProblemPage";

export default function PageError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <ProblemPage onRetry={retry} />;
}

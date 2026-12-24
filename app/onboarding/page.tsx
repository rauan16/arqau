"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import RequireAuth from "@/components/app/RequireAuth";
import SmartOnboarding from "@/components/app/SmartOnboarding";
import { useAuth } from "@/lib/auth-context";

function Onboarding() {
  const { onboardingComplete } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (onboardingComplete) router.replace("/dashboard");
  }, [onboardingComplete, router]);

  return onboardingComplete ? null : <SmartOnboarding />;
}

export default function OnboardingPage() {
  return <RequireAuth><Onboarding /></RequireAuth>;
}

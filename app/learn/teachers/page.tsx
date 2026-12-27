import type { Metadata } from "next";
import TeacherSheet from "@/components/app/learn/TeacherSheet";

export const metadata: Metadata = {
  title: "For teachers · ARQAU",
  description: "One number from each student shows which money idea a class has not understood yet. No accounts, names or devices for students.",
};

export default function Page() {
  return <TeacherSheet />;
}

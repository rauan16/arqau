import type { Metadata } from "next";
import TeacherSheet from "@/components/app/learn/TeacherSheet";

export const metadata: Metadata = {
  title: "For teachers · ARQAU Practice",
  description: "One lesson about free and promised money. See what a class understood before and after, without accounts or names.",
};

export default function Page() {
  return <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8 sm:py-12"><TeacherSheet /></div>;
}

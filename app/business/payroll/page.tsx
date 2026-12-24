import { redirect } from "next/navigation";

/** Old address: this page only repeated another one. */
export default function Page() {
  redirect("/business/employees");
}

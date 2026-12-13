import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAgentLike } from "@/lib/permissions";

export default async function Home() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  redirect(isAgentLike(session.user.systemRole) ? "/dashboard" : "/tickets");
}

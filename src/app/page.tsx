import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
/** There is nothing public here: people go to their own dashboard or to sign in. */
export default async function Home() {
  const user = await currentUser(new Request("http://localhost/", { headers: { cookie: (await headers()).get("cookie") ?? "" } }));
  redirect(user ? `/${user.role}` : "/login");
}

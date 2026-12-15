"use client";
import { FlaskConical, GraduationCap, Presentation, ShieldCheck, UserPlus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useSWRConfig } from "swr";
import { Button, Input, LinkButton, useAction } from "@/components/ui";
import { api, useApi } from "@/lib/client";
const ROLES = [["student", "Student", GraduationCap], ["teacher", "Teacher", Presentation], ["admin", "Admin", ShieldCheck]] as const;
/** Only follows links inside this site, and only to pages the role can open. */
function destination(next: string | null, role: string) {
  if (!next || !/^\/(?![/\\])/.test(next)) return `/${role}`;
  const area = next.match(/^\/(student|teacher|admin)(\/|\?|$)/)?.[1];
  return area && area !== role ? `/${role}` : next;
}
function View() {
  const info = useApi<{ demo_mode: boolean; college_name: string }>("/public");
  const next = useSearchParams().get("next"), router = useRouter();
  const { mutate } = useSWRConfig();
  const [f, set] = useState({ email: "", password: "" }), [which, setWhich] = useState("");
  const { run, busy, error } = useAction();
  const enter = async (path: string, body: object) => {
    await run(async () => {
      const { role } = await api<{ role: string }>(path, { body });
      await mutate(() => true, undefined, { revalidate: false }); // Nothing cached for a previous user may show.
      router.replace(destination(next, role));
    });
    setWhich("");
  };
  return (
    <div className="mx-auto grid w-full max-w-md gap-7">
      <form onSubmit={(e) => { e.preventDefault(); void enter("/auth/login", f); }} className="space-y-5">
        <div><h1 className="text-[42px] leading-tight font-semibold">Welcome back</h1><p className="mt-1 text-mute">{info.data?.college_name ?? "Use your college account"}</p></div>
        <Input label="Email" type="email" autoComplete="email" required value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} /><Input label="Password" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => set({ ...f, password: e.target.value })} />
        {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" busy={busy && !which}>Sign in</Button>
        <LinkButton href="/register" size="lg" className="w-full" icon={UserPlus}>Register a new account</LinkButton>
        <p className="text-sm text-mute">Students and teachers can register. An administrator approves each account.</p>
      </form>
      {info.data?.demo_mode && <section id="demo" className="border-t border-line pt-6">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold"><FlaskConical className="size-5 text-gold" />Demo mode</h2><p className="mt-1 text-sm text-mute">Try a role with sample data. These buttons disappear when an administrator turns demo mode off.</p>
        <div className="mt-4 grid grid-cols-3 gap-2">{ROLES.map(([role, t, Icon]) => <button key={role} type="button" disabled={busy} onClick={() => { setWhich(role); void enter("/auth/demo", { role }); }} className="lift flex flex-col items-center gap-2 rounded-card border border-line bg-panel px-2 py-4 text-center text-sm disabled:opacity-60"><Icon className="size-6 text-gold" strokeWidth={1.6} /><span className="font-semibold">{which === role ? "Opening..." : t}</span></button>)}</div></section>}
    </div>
  );
}
export default function Page() { return <Suspense><View /></Suspense>; }

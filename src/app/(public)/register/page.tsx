"use client";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, Empty, Input, Select, Tabs, useAction } from "@/components/ui";
import { api, useApi } from "@/lib/client";
export default function Page() {
  const info = useApi<{ groups: { id: string; name: string; department: string; semester: number }[] }>("/public");
  const [role, setRole] = useState<"student" | "teacher">("student"), [pending, setPending] = useState(false);
  const [f, set] = useState({ name: "", email: "", password: "", class_group_id: "", department: "" });
  const { run, busy, error } = useAction();
  const field = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) });
  if (pending) return <div className="mx-auto max-w-md"><Empty icon={MailCheck} title="Your request was sent">An administrator needs to approve it before you can sign in. <Link href="/login" className="text-blue-lift hover:underline">Back to sign in</Link></Empty></div>;
  return (
    <form className="mx-auto w-full max-w-md space-y-5" onSubmit={(e) => { e.preventDefault(); void run(async () => {
      await api("/auth/register", { body: { name: f.name, email: f.email, password: f.password, role, ...(role === "student" ? { class_group_id: f.class_group_id } : { department: f.department }) } });
      setPending(true);
    }); }}>
      <div><h1 className="text-[38px] leading-tight font-semibold">Request an account</h1><p className="mt-1 text-mute">{"For students and faculty only. An administrator approves every account."}</p></div>
      <Tabs label="I am a" value={role} onChange={setRole} options={[["student", "Student"], ["teacher", "Teacher"]]} />
      <Input label="Full name" autoComplete="name" required minLength={2} maxLength={80} {...field("name")} /><Input label="Email" type="email" autoComplete="email" required {...field("email")} /><Input label="Password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters" {...field("password")} />
      {role === "student" ? <Select label="Class" required placeholder="Choose your class" options={(info.data?.groups ?? []).map((g) => [g.id, `${g.name}, ${g.department}, semester ${g.semester}`])} {...field("class_group_id")} /> : <Input label="Department" required maxLength={60} {...field("department")} />}
      {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>Request account</Button>
      <p className="text-sm text-mute">Already registered? <Link href="/login" className="text-blue-lift hover:underline">Sign in</Link></p>
    </form>
  );
}

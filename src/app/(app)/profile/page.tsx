"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { Badge, Button, Card, Input, Load, PageHeader, useAction } from "@/components/ui";
import { api, fmtDate, useMe, type Me } from "@/lib/client";

function Password() {
  const [f, set] = useState({ current: "", next: "" });
  const { run, busy, error } = useAction();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("/auth/password", { body: f }), "Password changed. Other devices have been signed out.")) set({ current: "", next: "" }); }}>
      <Input label="Current password" type="password" autoComplete="current-password" required value={f.current} onChange={(e) => set({ ...f, current: e.target.value })} />
      <Input label="New password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters" value={f.next} onChange={(e) => set({ ...f, next: e.target.value })} />
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Button type="submit" busy={busy}>Change password</Button>
    </form>
  );
}
function View({ me }: { me: Me }) {
  const { run, busy, error } = useAction();
  const { mutate } = useSWRConfig();
  const router = useRouter();
  const { user, student, settings } = me, given = student?.consent_status === "given";
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="Account">
        <dl className="space-y-3 text-sm">{[["Name", user.name], ["Email", user.email], ["Role", user.role], ["Department", user.department], ...(student ? [["Student number", student.student_number], ["Class", `${student.class_group}, semester ${student.semester}`]] : [])].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-mute">{k}</dt><dd className={k === "Role" ? "capitalize" : "min-w-0 break-words text-right"}>{v}</dd></div>)}</dl>
        <Button className="mt-5" icon={LogOut} onClick={async () => { await api("/auth/logout", { method: "POST" }); await mutate(() => true, undefined, { revalidate: false }); router.replace("/login"); }}>Sign out</Button>
      </Card>
      {student && (
        <Card title="Face verification consent" action={<Badge tone={given ? "green" : "grey"}>{given ? "Given" : student.consent_status === "withdrawn" ? "Withdrawn" : "Not given"}</Badge>}>
          <div className="space-y-3 text-sm text-soft">
            <p>{settings.demo_mode ? "In demo mode no face is analysed. S.Campus stores only a random token that stands in for a real reference." : "With your consent, a verification provider keeps an encrypted reference and S.Campus stores only its ID. Photographs are never stored."}</p>
            <p>Teachers and administrators cannot see your reference. Withdrawing deletes it straight away, and you can always ask your teacher to verify you by hand.</p>
            {student.consent_at && <p className="text-xs text-mute">Last changed {fmtDate(student.consent_at)}</p>}
            {error && <p role="alert" className="text-bad">{error}</p>}
            <Button busy={busy} variant={given ? "secondary" : "primary"} onClick={() => run(() => api("/consent", { body: { given: !given } }), given ? "Consent withdrawn and reference deleted." : "Consent saved.")}>{given ? "Withdraw and delete" : "Give consent"}</Button>
          </div>
        </Card>
      )}
      <Card title="Password">{user.is_demo ? <p className="text-sm text-mute">Demo accounts open with one click and have no password.</p> : <Password />}</Card>
    </div>
  );
}
export default function Page() { const me = useMe(); return <><PageHeader title="Profile and privacy" /><Load of={me}>{(m) => <View me={m} />}</Load></>; }

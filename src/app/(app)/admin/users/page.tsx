"use client";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { ActionDialog, Badge, Button, Card, Empty, Input, inputCls, Load, PageHeader, Select, Table, Tabs } from "@/components/ui";
import { api, useApi, useMe } from "@/lib/client";
export default function Page() {
  const me = useMe(), data = useApi<any[]>("/users"), groups = useApi<any[]>("/class-groups");
  const [role, setRole] = useState("all"), [text, setText] = useState("");
  const [add, setAdd] = useState<any>(null), [edit, setEdit] = useState<any>(null), [flip, setFlip] = useState<any>(null);
  const options = (groups.data ?? []).map((g): [string, string] => [g.id, g.name]), t = text.trim().toLowerCase();
  return (
    <>
      <PageHeader title="Users" sub="Accounts stay locked until they are active."><Button variant="primary" icon={UserPlus} onClick={() => setAdd({ name: "", email: "", password: "", role: "student", department: "", class_group_id: "" })}>Add user</Button></PageHeader>
      <Load of={data}>{(us) => { const off = us.filter((u) => !u.active).length; return (
        <Card pad={false}><div className="flex flex-wrap gap-3 p-4"><Tabs label="Role" value={role} onChange={setRole} options={[["all", `All ${us.length}`], ["student", "Students"], ["teacher", "Teachers"], ["admin", "Admins"], ["off", `Not active ${off}`]]} /><input type="search" aria-label="Search" placeholder="Search name, email or number" className={inputCls + " sm:!w-72"} value={text} onChange={(e) => setText(e.target.value)} /></div>
          <Table key={role + text} page={20} rows={us.filter((u) => (role === "all" || (role === "off" ? !u.active : u.role === role)) && (!t || `${u.name} ${u.email} ${u.student_number ?? ""}`.toLowerCase().includes(t)))} empty={<Empty title="No users match" />} cols={[
            { head: "Name", cell: (u) => <><span className="font-medium">{u.name}</span><span className="block text-xs text-mute">{u.email}</span></> }, { head: "Role", cell: (u) => <Badge tone={u.role === "admin" ? "violet" : u.role === "teacher" ? "blue" : "grey"}>{u.role[0].toUpperCase() + u.role.slice(1)}</Badge> }, { head: "Department", hide: true, cell: (u) => u.department }, { head: "Class", hide: true, cell: (u) => u.class_group && <>{u.class_group}<span className="block text-xs text-mute">{u.student_number}</span></> },
            { head: "Account", cell: (u) => u.active ? <Badge tone="green">Active</Badge> : <Badge tone="yellow">Not active</Badge> },
            { head: "Actions", right: true, cell: (u) => <span className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => setEdit({ ...u })}>Edit</Button>{u.id !== me.data?.user.id && <Button size="sm" variant={u.active ? "ghost" : "primary"} onClick={() => setFlip(u)}>{u.active ? "Deactivate" : "Activate"}</Button>}</span> }]} /></Card>); }}</Load>
      <ActionDialog open={!!add} onClose={() => setAdd(null)} title="Add user" label="Create account" done="Account created." action={() => api("/users", { body: { ...add, class_group_id: add.role === "student" ? add.class_group_id : undefined } })}>{add && <>
        <Input label="Full name" required minLength={2} maxLength={80} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /><Input label="Email" type="email" required autoComplete="off" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} />
        <Input label="First password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters. They can change it from their profile." value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} />
        <Select label="Role" value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })} options={[["student", "Student"], ["teacher", "Teacher"], ["admin", "Administrator"]]} />{add.role === "student" ? <Select label="Class" required placeholder="Choose a class" value={add.class_group_id} onChange={(e) => setAdd({ ...add, class_group_id: e.target.value })} options={options} /> : <Input label="Department" required={add.role === "teacher"} maxLength={60} value={add.department} onChange={(e) => setAdd({ ...add, department: e.target.value })} />}</>}</ActionDialog>
      <ActionDialog open={!!edit} onClose={() => setEdit(null)} title="Edit user" label="Save" done="User saved." action={() => api(`/users/${edit.id}`, { method: "PATCH", body: { name: edit.name, department: edit.department || undefined, class_group_id: edit.class_group_id || undefined } })}>{edit && <><Input label="Full name" required minLength={2} maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Input label="Department" required maxLength={60} value={edit.department} onChange={(e) => setEdit({ ...edit, department: e.target.value })} />{edit.role === "student" && <Select label="Class" value={edit.class_group_id} onChange={(e) => setEdit({ ...edit, class_group_id: e.target.value })} options={options} />}</>}</ActionDialog>
      <ActionDialog open={!!flip} onClose={() => setFlip(null)} title={`${flip?.active ? "Deactivate" : "Activate"} ${flip?.name}?`} label={flip?.active ? "Deactivate" : "Activate"} danger={flip?.active} done="Account updated." action={() => api(`/users/${flip.id}`, { method: "PATCH", body: { active: !flip.active } })}><p>{flip?.active ? "They will be signed out straight away. Their records are kept." : `They will be able to sign in as a ${flip?.role}.`}</p></ActionDialog>
    </>
  );
}

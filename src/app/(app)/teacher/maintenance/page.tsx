"use client";
import { useState } from "react";
import { ReportForm } from "@/components/forms/report-form";
import { ReportList, type Report } from "@/components/report-list";
import { Card, Load, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { useApi, useMe, useTwin } from "@/lib/client";
export default function Page() {
  const twin = useTwin(), me = useMe(), reports = useApi<Report[]>("/maintenance");
  const [n, setN] = useState(0);
  const [show, setShow] = useState<"open" | "mine" | "resolved">("open");
  return (
    <>
      <PageHeader title="Maintenance" sub="Report broken equipment and follow what happens to it." />
      <div className="grid items-start gap-4 lg:grid-cols-[400px_1fr]">
        <Card title="New report"><Load of={twin} skeleton={<Skeleton className="h-96" />}>{(t) => <ReportForm key={n} rooms={t.rooms} onDone={() => setN(n + 1)} />}</Load></Card>
        <Card title="Reports" pad={false} action={<Tabs label="Show" value={show} onChange={setShow} options={[["open", "Open"], ["mine", "Mine"], ["resolved", "Resolved"]]} />}><Load of={reports} skeleton={<Skeleton className="m-5 h-40" />}>{(r) => <ReportList reports={r.filter((x) => show === "mine" ? x.reported_by === me.data?.user.id : (x.status === "resolved") === (show === "resolved"))} empty="No reports here" />}</Load></Card>
      </div>
    </>
  );
}

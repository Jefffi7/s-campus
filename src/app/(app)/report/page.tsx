"use client";
import { useState } from "react";
import { ReportForm } from "@/components/forms/report-form";
import { ReportList, type Report } from "@/components/report-list";
import { Card, Load, PageHeader, Skeleton } from "@/components/ui";
import { useApi, useTwin } from "@/lib/client";
export default function Page() {
  const twin = useTwin();
  const reports = useApi<Report[]>("/maintenance");
  const [n, setN] = useState(0);
  return (
    <>
      <PageHeader title="Report an issue" sub="Tell the campus team about anything broken. You can follow each report here." />
      <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
        <Card title="New report"><Load of={twin} skeleton={<Skeleton className="h-96" />}>{(t) => <ReportForm key={n} rooms={t.rooms} onDone={() => setN(n + 1)} />}</Load></Card>
        <Card title="Your reports" pad={false}><Load of={reports} skeleton={<Skeleton className="m-5 h-40" />}>{(r) => <ReportList reports={r} empty="You have not reported anything yet" />}</Load></Card>
      </div>
    </>
  );
}

"use client";
import { useState } from "react";
import { InsightList, LEVEL, type Insight } from "@/components/insights";
import { Card, Load, PageHeader, Tabs } from "@/components/ui";
import { useApi } from "@/lib/client";
export default function Page() {
  const data = useApi<Insight[]>("/insights");
  const [area, setArea] = useState("all");
  return (
    <>
      <PageHeader title="Campus intelligence" sub="Findings worked out by fixed rules from the records in the database. When a record changes, the list changes." />
      <Load of={data}>{(all) => {
        const items = all.filter((i) => area === "all" || i.area === area);
        return (
          <>
            <div className="mb-4"><Tabs label="Area" value={area} onChange={setArea} options={[["all", `All ${all.length}`], ["resources", "Resources"], ["maintenance", "Maintenance"], ["attendance", "Attendance"]]} /></div>
            <div className="space-y-4">{(Object.keys(LEVEL) as Insight["level"][]).map((l) => { const own = items.filter((i) => i.level === l); return own.length ? <Card key={l} pad={false} title={`${LEVEL[l][0]} (${own.length})`}><InsightList items={own} /></Card> : null; })}{!items.length && <Card><InsightList items={[]} /></Card>}</div>
          </>);
      }}</Load>
    </>
  );
}

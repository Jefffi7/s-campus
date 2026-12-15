"use client";
import { ResourceExplorer } from "@/components/resource-explorer";
import { Load, PageHeader } from "@/components/ui";
import { useTwin } from "@/lib/client";
export default function Page() {
  const twin = useTwin();
  return <><PageHeader title="Resource explorer" sub="Find out where things are and how many can be used right now." /><Load of={twin}>{(t) => <ResourceExplorer rooms={t.rooms} />}</Load></>;
}

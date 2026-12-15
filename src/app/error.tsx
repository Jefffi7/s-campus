"use client";
import { ErrorState } from "@/components/ui";
export default function Problem({ reset }: { error: Error; reset: () => void }) { return <main className="mx-auto max-w-lg p-8"><ErrorState error={new Error("Something went wrong on this page.")} retry={reset} /></main>; }

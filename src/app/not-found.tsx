import { LinkButton } from "@/components/ui";
export default function NotFound() { return <main className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-3xl font-semibold">This page does not exist</h1><p className="mt-2 text-mute">The link may be old or mistyped.</p><LinkButton href="/" variant="primary" className="mt-6">Open S.Campus</LinkButton></div></main>; }

import Image from "next/image";
import { Logo } from "@/components/logo";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell-bg min-h-dvh lg:grid lg:grid-cols-[minmax(430px,36%)_1fr]">
      <div className="relative h-52 sm:h-72 lg:order-2 lg:h-auto"><Image src="/images/campus.jpg" alt="The college entrance, with white columns and terracotta bands under a blue sky" fill priority sizes="(min-width: 1024px) 64vw, 100vw" className="object-cover object-[72%_40%] lg:object-[66%_50%]" /></div>
      <main className="flex flex-col px-5 py-8 sm:px-10 lg:min-h-dvh lg:px-12">
        <Logo />
        <div className="my-auto py-8">{children}</div>
        <p className="text-[13px] text-mute">For students and faculty of the college only.</p>
      </main>
    </div>
  );
}

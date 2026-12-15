/** Takes its text colour from the surface it sits on. */
export const Logo = ({ large }: { large?: boolean }) => (
  <span className={`flex items-center font-serif font-medium ${large ? "gap-4 text-[34px]" : "gap-3 text-[23px]"}`}>
    <svg viewBox="0 0 32 32" className={large ? "size-12" : "size-8"} aria-hidden><rect width="32" height="32" rx="9" fill="#e9b65c" /><path d="M8 22V13l8-5 8 5v9" fill="none" stroke="#22324a" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" /><circle cx="16" cy="17.5" r="2.8" fill="#22324a" /></svg>
    <span>S.Campus</span>
  </span>
);

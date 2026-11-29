/** Illustration animée de la lecture (maquette Scan) : ondes + téléphone + carte en bois qui flotte. */
export function ScanVisual({ reader = "phone" }: { reader?: "phone" | "usb" }) {
  return (
    <div className="relative flex size-[280px] items-center justify-center" aria-hidden>
      {[0, 0.8, 1.6].map((delay) => (
        <span
          key={delay}
          className="absolute inset-0 animate-scan-ring rounded-full border-2 border-[#9DB2EE]"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
      <div className="relative flex h-[200px] w-[120px] justify-center rounded-3xl border-[3px] border-white bg-primary pt-10">
        <svg
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M6 8.5a5 5 0 0 1 0 7" />
          <path d="M9.5 6a9 9 0 0 1 0 12" />
          <path d="M13 3.5a13 13 0 0 1 0 17" />
        </svg>
      </div>
      <div className="absolute bottom-[18px] flex h-[94px] w-[150px] animate-bob-straight items-center justify-center gap-2 rounded-[14px] border-2 border-wood-border bg-wood text-2xl font-extrabold text-wood-ink shadow-[0_8px_20px_rgba(0,0,0,.25)]">
        <span className="flex size-[26px] items-center justify-center rounded-full border-2 border-wood-ink text-[8px]">
          TE
        </span>
        #···
      </div>
      {reader === "usb" && <span className="sr-only">Lecteur USB</span>}
    </div>
  );
}

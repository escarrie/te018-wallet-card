import { cn } from "@/lib/utils";

const SIZES = {
  xs: { box: "h-[42px] w-16 rounded-[9px]", num: "text-[15px]", text: "hidden" },
  sm: { box: "h-[62px] w-24 rounded-sm", num: "text-[17px]", text: "text-[10px]" },
  md: { box: "h-[84px] w-[132px] rounded-md", num: "text-xl", text: "text-xs tracking-[0.5px]" },
  lg: { box: "h-[120px] w-[190px] rounded-xl", num: "text-[30px]", text: "text-sm tracking-[0.5px]" },
} as const;

/** Visuel d'une carte en bois : numéro gravé (`#042`) et texte gravé optionnel. */
export function WoodCard({
  number,
  text,
  size = "sm",
  className,
  floating = false,
}: {
  number: number | null | undefined;
  text?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  floating?: boolean;
}) {
  const s = SIZES[size];
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex shrink-0 flex-col items-center justify-center gap-0.5 border-2 border-wood-border bg-wood text-wood-ink",
        s.box,
        floating && "animate-bob shadow-lg",
        className,
      )}
    >
      <span className={cn("font-extrabold", s.num)}>{formatCardNumber(number)}</span>
      {text && <span className={cn("max-w-[90%] truncate font-bold", s.text)}>{text}</span>}
    </div>
  );
}

/** `42` → `#042`. */
export function formatCardNumber(number: number | null | undefined): string {
  if (number === null || number === undefined) return "#—";
  return `#${String(number).padStart(3, "0")}`;
}

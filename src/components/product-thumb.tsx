import { categoryColor, initialOf } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/** Photo du produit, ou pastille couleur de la catégorie + initiale. */
export function ProductThumb({
  name,
  imageUrl,
  color,
  className,
  textClassName = "text-xl",
}: {
  name: string;
  imageUrl?: string | null;
  color?: string | null;
  className?: string;
  textClassName?: string;
}) {
  const c = categoryColor(color);
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- photo servie par MinIO / route locale, déjà en 512 px WebP
    return <img src={imageUrl} alt="" className={cn("shrink-0 rounded-[14px] object-cover", className)} />;
  }
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[14px] font-extrabold",
        textClassName,
        className,
      )}
      style={{ background: c.bg, color: c.fg }}
      aria-hidden
    >
      {initialOf(name || "?")}
    </span>
  );
}

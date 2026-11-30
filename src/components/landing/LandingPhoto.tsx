import Image from "next/image";

const ratioClass = {
  wide: "aspect-[16/10]",
  portrait: "aspect-[4/3] md:aspect-[4/5]",
  square: "aspect-square",
} as const;

interface LandingPhotoProps {
  src: string;
  alt: string;
  caption: string;
  sizes: string;
  ratio?: keyof typeof ratioClass;
  className?: string;
  priority?: boolean;
}

/**
 * Cadre d'image de l'accueil : ratio fixe et recadrage `object-cover`,
 * pour accepter n'importe quelle image sans casser la mise en page.
 */
export function LandingPhoto({
  src,
  alt,
  caption,
  sizes,
  ratio = "wide",
  className = "",
  priority = false,
}: LandingPhotoProps) {
  return (
    <figure className={`m-0 flex min-w-0 flex-col gap-2.5 ${className}`}>
      <div className={`relative overflow-hidden rounded-3xl bg-brand-100 ${ratioClass[ratio]}`}>
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized
          className="object-cover"
        />
      </div>
      <figcaption className="text-[13px] leading-[1.5] text-ink-muted">{caption}</figcaption>
    </figure>
  );
}

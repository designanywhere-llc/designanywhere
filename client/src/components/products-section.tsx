import { useState } from "react";
import { Armchair, ChevronLeft, ChevronRight, Music, Sun } from "lucide-react";
import { ResponsiveImage } from "@/components/responsive-image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  products,
  type ProductCard,
  type ProductFigure,
  type ProductGalleryGroup,
  type ProductPlaceholderIcon,
} from "@/content/products";
import { PRODUCT_IMAGE_SIZES } from "@/lib/imageMeta";
import { publicUrl } from "@/lib/publicUrl";

const placeholderIcons: Record<ProductPlaceholderIcon, typeof Sun> = {
  garden: Sun,
  music: Music,
  furniture: Armchair,
};

function PlaceholderTile({ icon }: { icon: ProductPlaceholderIcon }) {
  const Icon = placeholderIcons[icon];
  return (
    <div className="flex min-h-[16rem] flex-1 flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-800 via-slate-700 to-blue-900 px-6 text-center">
      <Icon className="h-12 w-12 text-blue-200" aria-hidden="true" />
      <p className="text-sm font-medium tracking-wide text-blue-50">Renders coming soon</p>
    </div>
  );
}

function ProductGallery({ group, productTitle }: { group: ProductGalleryGroup; productTitle: string }) {
  const [index, setIndex] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const count = group.figures.length;
  const figure = group.figures[index] ?? group.figures[0];
  const label = group.title || productTitle;

  const show = (next: number) => {
    setIndex((next + count) % count);
  };

  if (!figure) return null;

  return (
    <div className="min-w-0">
      {group.title ? (
        <h4 className="mb-3 text-sm font-semibold tracking-wide text-slate-800">{group.title}</h4>
      ) : null}
      <figure className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <div className="relative aspect-[4/3]">
          <ResponsiveImage
            src={publicUrl(figure.file)}
            alt={figure.alt}
            sizes={PRODUCT_IMAGE_SIZES}
            pictureClassName="absolute inset-0"
            className="h-full w-full object-contain"
          />
        </div>
        <figcaption className="flex flex-col gap-3 border-t border-slate-200 bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-700" aria-live="polite">
            {figure.caption}
            <span className="text-slate-600">
              {" "}
              · {index + 1} of {count}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              onClick={() => show(index - 1)}
              aria-label={`Previous image for ${label}`}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              onClick={() => show(index + 1)}
              aria-label={`Next image for ${label}`}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center rounded-md border border-slate-300 px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              onClick={() => setEnlarged(true)}
              aria-label={`View larger: ${figure.caption}`}
            >
              View larger
            </button>
          </div>
        </figcaption>
      </figure>
      <ul className="mt-3 flex gap-2 overflow-x-auto" aria-label={`${label} images`}>
        {group.figures.map((item, itemIndex) => (
          <li key={item.file} className="shrink-0">
            <Thumbnail
              figure={item}
              pressed={itemIndex === index}
              onSelect={() => show(itemIndex)}
            />
          </li>
        ))}
      </ul>
      <Dialog open={enlarged} onOpenChange={setEnlarged}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>{figure.caption}</DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <img
            src={publicUrl(figure.file)}
            alt={figure.alt}
            className="h-auto w-full rounded-md bg-slate-100 object-contain"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Thumbnail({
  figure,
  pressed,
  onSelect,
}: {
  figure: ProductFigure;
  pressed: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={pressed}
      aria-label={`Show ${figure.caption}`}
      className={`block h-14 w-20 overflow-hidden rounded-md border bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
        pressed ? "border-blue-700 ring-2 ring-blue-700" : "border-slate-300"
      }`}
    >
      <img
        src={publicUrl(figure.file)}
        alt=""
        className="h-full w-full object-contain"
        loading="lazy"
        decoding="async"
      />
    </button>
  );
}

function ProductCardView({ product }: { product: ProductCard }) {
  const titleId = `product-${product.id}-title`;
  return (
    <article
      aria-labelledby={titleId}
      data-testid={`card-product-${product.id}`}
      className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="p-6 pb-0">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">{product.brand}</p>
          <p className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
            {product.status}
          </p>
        </div>
        <h3 id={titleId} className="text-xl font-bold text-slate-900">
          {product.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{product.summary}</p>
      </div>
      <div className={product.media.kind === "placeholder" ? "flex flex-1 flex-col p-6" : "p-6"}>
        {product.media.kind === "placeholder" ? (
          <PlaceholderTile icon={product.media.icon} />
        ) : (
          <div
            className={
              product.media.groups.length > 1 ? "grid grid-cols-1 gap-8 md:grid-cols-2" : "grid grid-cols-1"
            }
          >
            {product.media.groups.map((group) => (
              <ProductGallery
                key={group.title || product.id}
                group={group}
                productTitle={product.title}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

function productSpan(layout: ProductCard["layout"]): string {
  switch (layout) {
    case "wide":
      return "md:col-span-2 lg:col-span-6";
    case "feature":
      return "lg:col-span-4";
    case "compact":
      return "lg:col-span-2";
    default:
      return "lg:col-span-3";
  }
}

export function ProductsSection() {
  return (
    <section id="products" aria-labelledby="products-heading" className="scroll-mt-20 bg-slate-50 py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <span className="mb-3 block text-sm font-semibold uppercase tracking-[0.2em] text-blue-600">
            Products
          </span>
          <h2 id="products-heading" className="mb-4 text-4xl font-bold text-slate-900 md:text-5xl">
            Our products
          </h2>
          <p className="text-lg leading-relaxed text-slate-600">
            Design Anywhere designs and develops its own products. Each one is in&nbsp;development.
          </p>
        </div>
        <ul className="grid list-none grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-6">
          {products.map((product) => (
            <li key={product.id} className={productSpan(product.layout)}>
              <ProductCardView product={product} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

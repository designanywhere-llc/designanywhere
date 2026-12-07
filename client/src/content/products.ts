/**
 * Home page product lineup.
 *
 * Brand names that are not chosen yet live only in `productBrandLabels`.
 * Swap them here. Components read this file and do not hard-code those labels.
 * Tech Bro Gardens and the Business Hub kit already have names.
 */
export const productBrandLabels = {
  musicBox: "[Music Box Brand]",
  solar: "[Solar Brand]",
  furniture: "[Furniture Brand]",
} as const;

export const PRODUCT_STATUS_LABEL = "In development" as const;

export type ProductFigure = {
  /** Path under `client/public`, without a leading slash. */
  file: string;
  alt: string;
  caption: string;
};

export type ProductGalleryGroup = {
  title: string;
  figures: ProductFigure[];
};

export type ProductPlaceholderIcon = "garden" | "music" | "furniture";

export type ProductMedia =
  | { kind: "placeholder"; icon: ProductPlaceholderIcon }
  | { kind: "gallery"; groups: ProductGalleryGroup[] };

export type ProductCard = {
  id: string;
  brand: string;
  title: string;
  summary: string;
  status: typeof PRODUCT_STATUS_LABEL;
  /**
   * standard: half of the row.
   * wide: the full row (paired drawings).
   * compact: a narrow tile beside a feature card.
   * feature: the wider tile, used for screenshot-led products.
   */
  layout: "standard" | "wide" | "compact" | "feature";
  media: ProductMedia;
};

export const products: readonly ProductCard[] = [
  {
    id: "tech-bro-gardens",
    brand: "Tech Bro Gardens",
    title: "Solar Root Ring and Solar Plant Trellis",
    summary:
      "Solar-powered root heater coils and heated trellises for winter plant protection.",
    status: PRODUCT_STATUS_LABEL,
    layout: "standard",
    media: { kind: "placeholder", icon: "garden" },
  },
  {
    id: "music-box-kit",
    brand: productBrandLabels.musicBox,
    title: "Custom music box kit",
    summary:
      "A customizable mechanical music box kit. The comb and cylinder are built for a song you choose.",
    status: PRODUCT_STATUS_LABEL,
    layout: "standard",
    media: { kind: "placeholder", icon: "music" },
  },
  {
    id: "solar-carport-patio",
    brand: productBrandLabels.solar,
    title: "Solar Carport and Solar Patio",
    summary:
      "A modular 24×24 ft two-car solar carport canopy, and a solar patio and pergola. The figures are engineering layouts from the current design.",
    status: PRODUCT_STATUS_LABEL,
    layout: "wide",
    media: {
      kind: "gallery",
      groups: [
        {
          title: "Solar Carport",
          figures: [
            {
              file: "images/products/solar-carport/standard-2car-24x24-layout.webp",
              alt: "Plan view of the standard 2-car 24 by 24 foot modular solar canopy, with an 18-module array, eight posts, and 24 feet of clear parking.",
              caption: "24×24 ft canopy plan",
            },
            {
              file: "images/products/solar-carport/standard-2car-24x24-section.webp",
              alt: "Depth section of the 24 by 24 foot, 8-post solar canopy, showing columns, beams, purlins, and a fixed monoslope roof.",
              caption: "24×24 ft canopy section",
            },
            {
              file: "images/products/solar-carport/l1-option-c-20x24-demo.webp",
              alt: "Site layout of a 20 by 24 foot solar carport beside a house and garage, with a fixed south tilt.",
              caption: "20×24 ft site layout",
            },
          ],
        },
        {
          title: "Solar Patio",
          figures: [
            {
              file: "images/products/solar-patio/fa-site-l1-l4-iso.webp",
              alt: "Isometric engineering view of the solar patio and pergola together with the ground-level carport frames.",
              caption: "Patio and pergola isometric",
            },
            {
              file: "images/products/solar-patio/fa-site-l1-l4-iso-elevated-pad.webp",
              alt: "Isometric engineering view of the patio and pergola on an elevated pad above the ground-level carport frames.",
              caption: "Elevated patio pad",
            },
            {
              file: "images/products/solar-patio/site-l1-l4-plan.webp",
              alt: "Dimensioned plan of the solar carport, patio, and related canopy locations around a house.",
              caption: "Site plan",
            },
          ],
        },
      ],
    },
  },
  {
    id: "western-kotatsu",
    brand: productBrandLabels.furniture,
    title: "Western Kotatsu tables",
    summary:
      "Heated kotatsu tables at Western seating height, and other furniture from the same line.",
    status: PRODUCT_STATUS_LABEL,
    layout: "compact",
    media: { kind: "placeholder", icon: "furniture" },
  },
  {
    id: "business-hub-kit",
    brand: "Design Anywhere",
    title: "Business Hub kit",
    summary:
      "A web business hub for small engineering firms: dashboards, project Gantt charts, and lead and job tracking. Screenshots are from the sample-data demo.",
    status: PRODUCT_STATUS_LABEL,
    layout: "feature",
    media: {
      kind: "gallery",
      groups: [
        {
          title: "",
          figures: [
            {
              file: "images/products/business-hub/demo-dashboard-desktop.webp",
              alt: "Desktop screenshot of the Design Anywhere business hub dashboard in the demo environment, with sample funnel stages and fictional business figures.",
              caption: "Demo dashboard",
            },
            {
              file: "images/products/business-hub/demo-gantt-desktop.webp",
              alt: "Desktop screenshot of the business hub Gantt view in the demo environment, with sample projects and a milestone and critical-path legend.",
              caption: "Demo project Gantt",
            },
            {
              file: "images/products/business-hub/marketing-business-systems-desktop.webp",
              alt: "Desktop screenshot of the Design Anywhere business systems overview, listing hub capabilities available today and items in development.",
              caption: "Business systems overview",
            },
          ],
        },
      ],
    },
  },
];

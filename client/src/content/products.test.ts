import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PRODUCT_STATUS_LABEL, productBrandLabels, products } from "./products";

test("placeholder brand labels are centralized", () => {
  assert.deepEqual(productBrandLabels, {
    musicBox: "[Music Box Brand]",
    solar: "[Solar Brand]",
    furniture: "[Furniture Brand]",
  });
  const brands = products.map((product) => product.brand);
  assert.ok(brands.includes(productBrandLabels.musicBox));
  assert.ok(brands.includes(productBrandLabels.solar));
  assert.ok(brands.includes(productBrandLabels.furniture));
});

test("every product card is labeled in development", () => {
  assert.deepEqual(
    products.map((product) => product.id),
    [
      "tech-bro-gardens",
      "music-box-kit",
      "solar-carport-patio",
      "western-kotatsu",
      "business-hub-kit",
    ],
  );
  for (const product of products) {
    assert.equal(product.status, PRODUCT_STATUS_LABEL);
    assert.equal(product.status, "In development");
  }
});

test("cards without imagery use placeholders and gallery files exist", () => {
  const placeholders = products
    .filter((product) => product.media.kind === "placeholder")
    .map((product) => product.id);
  assert.deepEqual(placeholders, ["tech-bro-gardens", "music-box-kit", "western-kotatsu"]);

  const publicRoot = path.join(process.cwd(), "client/public");
  for (const product of products) {
    const copy = [product.brand, product.title, product.summary].join("\n");
    assert.doesNotMatch(copy, /\b(jordan|morgan ellis|chatgpt|artificial intelligence)\b/i);
    if (product.media.kind !== "gallery") continue;
    for (const group of product.media.groups) {
      assert.ok(group.figures.length > 0);
      for (const figure of group.figures) {
        assert.ok(figure.alt.length > 40, figure.file);
        assert.doesNotMatch(figure.alt, /\b(jordan|morgan ellis)\b/i);
        assert.equal(fs.existsSync(path.join(publicRoot, figure.file)), true, figure.file);
      }
    }
  }
});

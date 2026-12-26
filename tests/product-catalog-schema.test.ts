import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { productCategories } from "@/features/products/categories";
import {
  type Product,
  type ProductCategoryId,
  productAvailabilities,
  productCategoryIds,
} from "@/features/products/types";
import type { Database } from "@/lib/supabase/database.types";

// Phase 04A has no database to query in unit tests, so this guard reads the
// migration and checks it against the hand-written types and the storefront data.
const migrationsDir = join(process.cwd(), "supabase", "migrations");
const migrationFile = readdirSync(migrationsDir).find((name) => name.endsWith("_product_catalog.sql"));
const sql = readFileSync(join(migrationsDir, migrationFile ?? "missing"), "utf8");

type Tables = Database["public"]["Tables"];
type Row<T extends keyof Tables> = Tables[T]["Row"];
type Insert<T extends keyof Tables> = Tables[T]["Insert"];
type Update<T extends keyof Tables> = Tables[T]["Update"];

/** Column names of `create table public.<name> (...)`, without the constraints. */
function sqlColumns(table: string) {
  const start = sql.indexOf(`create table public.${table} (`);
  expect(start, `table ${table} exists in the migration`).toBeGreaterThanOrEqual(0);
  const body = sql.slice(start, sql.indexOf("\n);", start));
  return [...body.matchAll(/^ {2}([a-z_]+)\s/gm)]
    .map((match) => match[1] ?? "")
    .filter((name) => name !== "constraint")
    .sort();
}

/** The column lists of `grant insert (...), update (...), delete on table public.<name>`. */
function sqlGrants(table: string) {
  const pattern = /grant insert \(([^)]+)\),\s*update \(([^)]+)\),\s*delete\s+on table public\.(\w+) to authenticated/g;
  const grant = [...sql.matchAll(pattern)].find((match) => match[3] === table);
  expect(grant, `write grant for ${table}`).toBeDefined();
  const list = (raw = "") =>
    raw
      .split(",")
      .map((name) => name.trim())
      .sort();
  return { insert: list(grant?.[1]), update: list(grant?.[2]) };
}

describe("product catalog migration and TypeScript types", () => {
  it("has a Row type with exactly the columns of each table", () => {
    const category: Row<"categories"> = {
      id: "",
      name: "",
      slug: "",
      description: null,
      display_order: 0,
      is_active: true,
      created_at: "",
      updated_at: "",
    };
    const product: Row<"products"> = {
      id: "",
      category_id: "",
      name: "",
      slug: "",
      description: null,
      price: null,
      availability_status: "on_request",
      is_published: false,
      created_at: "",
      updated_at: "",
    };
    const image: Row<"product_images"> = {
      id: "",
      product_id: "",
      storage_path: "",
      alt_text: "",
      display_order: 0,
      created_at: "",
    };

    expect(Object.keys(category).sort()).toEqual(sqlColumns("categories"));
    expect(Object.keys(product).sort()).toEqual(sqlColumns("products"));
    expect(Object.keys(image).sort()).toEqual(sqlColumns("product_images"));
  });

  it("allows writing exactly the columns the migration grants", () => {
    const categoryInsert: Required<Insert<"categories">> = {
      name: "",
      slug: "",
      description: null,
      display_order: 0,
      is_active: true,
    };
    const categoryUpdate: Required<Update<"categories">> = { ...categoryInsert };
    const productInsert: Required<Insert<"products">> = {
      category_id: "",
      name: "",
      slug: "",
      description: null,
      price: null,
      availability_status: "on_request",
      is_published: false,
    };
    const productUpdate: Required<Update<"products">> = { ...productInsert };
    const imageInsert: Required<Insert<"product_images">> = {
      product_id: "",
      storage_path: "",
      alt_text: "",
      display_order: 0,
    };
    const imageUpdate: Required<Update<"product_images">> = {
      storage_path: "",
      alt_text: "",
      display_order: 0,
    };

    expect(Object.keys(categoryInsert).sort()).toEqual(sqlGrants("categories").insert);
    expect(Object.keys(categoryUpdate).sort()).toEqual(sqlGrants("categories").update);
    expect(Object.keys(productInsert).sort()).toEqual(sqlGrants("products").insert);
    expect(Object.keys(productUpdate).sort()).toEqual(sqlGrants("products").update);
    expect(Object.keys(imageInsert).sort()).toEqual(sqlGrants("product_images").insert);
    expect(Object.keys(imageUpdate).sort()).toEqual(sqlGrants("product_images").update);
  });

  it("never grants the server-controlled columns", () => {
    for (const table of ["categories", "products", "product_images"]) {
      const { insert, update } = sqlGrants(table);
      for (const column of ["id", "created_at", "updated_at"]) {
        expect(insert, `${table} insert`).not.toContain(column);
        expect(update, `${table} update`).not.toContain(column);
      }
    }
  });

  it("seeds exactly the five storefront categories, in order", () => {
    const seeded = [
      ...sql.matchAll(/^ {2}\('([^']+)', '([a-z0-9-]+)', '([^']+)', (\d+)\)/gm),
    ].map((match) => ({
      label: match[1],
      id: match[2],
      description: match[3],
      order: Number(match[4]),
    }));

    // Later copy migrations may refresh the seeded descriptions; the final
    // wording must still match the storefront categories exactly.
    const copyFile = readdirSync(migrationsDir).find((name) =>
      name.endsWith("_category_copy.sql"),
    );
    expect(copyFile, "category copy migration exists").toBeDefined();
    const copySql = readFileSync(join(migrationsDir, copyFile ?? "missing"), "utf8");
    for (const match of copySql.matchAll(
      /set description = '([^']+)'\s+where slug = '([a-z0-9-]+)'/g,
    )) {
      const row = seeded.find((item) => item.id === match[2]);
      expect(row, `copy update targets seeded category ${match[2]}`).toBeDefined();
      if (row) row.description = match[1] ?? row.description;
    }

    expect(seeded.map((row) => row.id)).toEqual([...productCategoryIds]);
    expect(seeded).toEqual(
      productCategories.map((category, index) => ({
        label: category.label,
        id: category.id,
        description: category.description,
        order: index + 1,
      })),
    );
  });

  it("uses the same availability values as the storefront", () => {
    const match = /create type public\.product_availability as enum \(([^)]+)\)/.exec(sql);
    const values = (match?.[1] ?? "").split(",").map((value) => value.trim().replaceAll("'", ""));

    expect(values).toEqual([...productAvailabilities]);
  });

  it("keeps the price an integer of piasters that cannot be negative", () => {
    expect(sql).toMatch(/\bprice integer,/);
    expect(sql).toMatch(/check \(price is null or price >= 0\)/);
  });

  it("enables row level security on every catalog table", () => {
    for (const table of ["categories", "products", "product_images"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("inserts no sample products", () => {
    expect(sql).not.toMatch(/insert into public\.(products|product_images)/);
  });

  it("converts database rows to the Product shape the storefront renders", () => {
    // Phase 04B writes the real mapper; this proves the rows carry what Product needs.
    const toProduct = (
      row: Row<"products">,
      categoryId: ProductCategoryId,
      images: Row<"product_images">[],
    ): Product => ({
      slug: row.slug,
      name: row.name,
      categoryId,
      description: row.description,
      pricePiasters: row.price,
      availability: row.availability_status,
      images: images.map((image) => ({ src: image.storage_path, alt: image.alt_text })),
    });

    const product = toProduct(
      {
        id: "1",
        category_id: "c",
        name: "رسيفر",
        slug: "receiver-1",
        description: null,
        price: 150000,
        availability_status: "in_stock",
        is_published: true,
        created_at: "",
        updated_at: "",
      },
      "receivers",
      [
        {
          id: "i",
          product_id: "1",
          storage_path: "products/receiver-1/front.jpg",
          alt_text: "واجهة الرسيفر",
          display_order: 0,
          created_at: "",
        },
      ],
    );

    expect(product).toMatchObject({
      pricePiasters: 150000,
      availability: "in_stock",
      images: [{ src: "products/receiver-1/front.jpg", alt: "واجهة الرسيفر" }],
    });
  });
});

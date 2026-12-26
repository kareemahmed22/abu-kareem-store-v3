import { describe, expect, it } from "vitest";

import {
  allowedImageMimes,
  buildImagePath,
  checkImageBytes,
  imageMessages,
  classifyImagePath,
  isNewImagePath,
  MAX_IMAGE_BYTES,
  sniffImageType,
} from "@/features/products/image-rules";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const webp = Uint8Array.from([...Buffer.from("RIFF"), 1, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);
const gif = Uint8Array.from(Buffer.from("GIF89a\u0001\u0000"));
const svg = Uint8Array.from(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
const html = Uint8Array.from(Buffer.from("<html><script>alert(1)</script></html>"));
const wave = Uint8Array.from([...Buffer.from("RIFF"), 1, 0, 0, 0, ...Buffer.from("WAVEfmt ")]);

describe("image content checks", () => {
  it("recognises JPEG, PNG and WebP from their first bytes", () => {
    expect(sniffImageType(jpeg)).toBe("image/jpeg");
    expect(sniffImageType(png)).toBe("image/png");
    expect(sniffImageType(webp)).toBe("image/webp");
    expect(allowedImageMimes).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });

  it("rejects everything else, whatever the file is called", () => {
    for (const bytes of [gif, svg, html, wave, Uint8Array.from([]), Uint8Array.from([0xff, 0xd8])]) {
      expect(sniffImageType(bytes)).toBeNull();
    }
  });

  it("accepts a valid image and chooses the extension from the content", () => {
    expect(checkImageBytes(jpeg)).toEqual({ ok: true, mime: "image/jpeg", extension: "jpg" });
    expect(checkImageBytes(png)).toEqual({ ok: true, mime: "image/png", extension: "png" });
    expect(checkImageBytes(webp)).toEqual({ ok: true, mime: "image/webp", extension: "webp" });
  });

  it("refuses empty, disallowed and oversized files with a clear reason", () => {
    expect(checkImageBytes(new Uint8Array(0))).toEqual({ ok: false, message: imageMessages.empty });
    expect(checkImageBytes(svg)).toEqual({ ok: false, message: imageMessages.type });
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(jpeg);
    expect(checkImageBytes(big)).toEqual({ ok: false, message: imageMessages.tooLarge });
    const exactly = new Uint8Array(MAX_IMAGE_BYTES);
    exactly.set(jpeg);
    expect(checkImageBytes(exactly).ok).toBe(true);
  });
});

describe("storage paths", () => {
  const product = "00000000-0000-4000-8000-0000000000d1";
  const other = "00000000-0000-4000-8000-0000000000d2";
  const file = "aaaaaaaa-0000-4000-8000-000000000001";

  it("always puts a file in its own product's folder", () => {
    const path = buildImagePath(product, file, "webp");
    expect(path).toBe(`${product}/${file}.webp`);
    expect(isNewImagePath(product, path)).toBe(true);
    expect(classifyImagePath(product, path)).toBe("own");
  });

  it("only accepts the exact shape an upload ticket creates", () => {
    for (const path of [
      `${other}/${file}.jpg`, // another product
      `${product}/${file}.gif`, // type not allowed
      `${product}/${file}.JPG`,
      `${product}/${file}.jpg/extra`,
      `${product}/x.jpg`, // not a uuid
      `${product}/../${other}/${file}.jpg`,
      `${product}x/${file}.jpg`,
      `/${product}/${file}.jpg`,
      `${product}/${file}.jpg\n`,
    ]) {
      expect(isNewImagePath(product, path), path).toBe(false);
    }
  });

  describe("classifying a stored path before deleting its file", () => {
    it.each([
      [`${product}/${file}.png`, "own"],
      [`${product}/old/photo.jpg`, "own"],
      ["products/receiver.jpg", "legacy"], // Phase 04A style
      ["receiver.jpg", "legacy"],
      ["a/b/c-1_2.webp", "legacy"],
    ])("%s is %s", (path, kind) => expect(classifyImagePath(product, path)).toBe(kind));

    it.each([
      ["another product's folder", `${other}/${file}.jpg`],
      ["the folder alone", product],
      ["a trailing slash", `${product}/`],
      ["an absolute path", "/etc/passwd"],
      ["a traversal", `${product}/../${other}/x.jpg`],
      ["a leading traversal", "../x.jpg"],
      ["a dot segment", "./x.jpg"],
      ["a backslash", "a\\b.jpg"],
      ["a URL", "https://example.com/x.jpg"],
      ["an empty segment", "a//b.jpg"],
      ["a space", "a b.jpg"],
      ["non-ASCII", "صورة.jpg"],
      ["a control character", "a\u0000b.jpg"],
      ["an empty path", ""],
      ["a very long path", "a".repeat(501)],
    ])("refuses %s", (_label, path) => expect(classifyImagePath(product, path)).toBe("unsafe"));
  });
});

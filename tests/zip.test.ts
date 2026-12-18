import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32, makeZip, slug } from "../src/apps/copytheirstyle/zip";

test("zip: CRC-32, file names and a readable stored archive", async () => {
  assert.equal(crc32(new TextEncoder().encode("hello world")), 0x0d4a1185);
  assert.equal(slug("Outfit Kondangan: Navy & Abu!"), "outfit-kondangan-navy-abu");
  assert.equal(slug("!!!"), "post");

  const files = [
    { name: "01-a.jpg", bytes: new Uint8Array([1, 2, 3, 4]) },
    { name: "02-b.png", bytes: new TextEncoder().encode("hello world") },
  ];
  const zip = new Uint8Array(await makeZip(files).arrayBuffer());
  const view = new DataView(zip.buffer);
  // End of central directory: entry count and where the directory starts.
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);
  let at = view.getUint32(end + 16, true);
  for (const file of files) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    assert.equal(new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)), file.name);
    assert.equal(view.getUint32(at + 16, true), crc32(file.bytes));
    // The local header points at the stored bytes.
    assert.equal(view.getUint32(local, true), 0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true);
    assert.deepEqual(zip.subarray(start, start + size), file.bytes);
    at += 46 + nameLength;
  }
});

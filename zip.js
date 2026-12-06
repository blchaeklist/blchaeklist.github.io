/* BLchaek List - .zip writer / reader (no dependency).
   Same code as BLjang Index: files are stored uncompressed (covers are already JPEG), and
   the reader also understands deflate-compressed zips through the browser's DecompressionStream. */
(function () {
  "use strict";
  const enc = new TextEncoder();
  const MAX_BACKUP_BYTES = 300 * 1024 * 1024;
  const MAX_ENTRY_BYTES = 40 * 1024 * 1024;

    const CRC_TABLE = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    function crc32(u8) {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    }
  
    function buildZip(entries) {
      const parts = [];
      const central = [];
      let offset = 0;
      const now = new Date();
      const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
      const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      let cenSize = 0;
      entries.forEach(e => {
        const nameBytes = enc.encode(e.name);
        const size = e.data.length;
        const crc = crc32(e.data);
        const local = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true);
        lv.setUint16(10, dosTime, true);
        lv.setUint16(12, dosDate, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, size, true);
        lv.setUint32(22, size, true);
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);
        local.set(nameBytes, 30);
        parts.push(local, e.data);
  
        const cen = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cen.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint16(12, dosTime, true);
        cv.setUint16(14, dosDate, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, size, true);
        cv.setUint32(24, size, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);
        cen.set(nameBytes, 46);
        central.push(cen);
        cenSize += cen.length;
        offset += local.length + size;
      });
      const end = new Uint8Array(22);
      const ev = new DataView(end.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, entries.length, true);
      ev.setUint16(10, entries.length, true);
      ev.setUint32(12, cenSize, true);
      ev.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [end]), { type: "application/zip" });
    }
  
    async function readZip(file) {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("too-big");
      const buf = await file.arrayBuffer();
      const u8 = new Uint8Array(buf);
      const dv = new DataView(buf);
      let eocd = -1;
      for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error("not-zip");
      const count = dv.getUint16(eocd + 10, true);
      let p = dv.getUint32(eocd + 16, true);
      if (count > 6000) throw new Error("too-many");
      const dec = new TextDecoder();
      const entries = new Map();
      for (let i = 0; i < count; i++) {
        if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error("not-zip");
        const method = dv.getUint16(p + 10, true);
        const csize = dv.getUint32(p + 20, true);
        const usize = dv.getUint32(p + 24, true);
        const nlen = dv.getUint16(p + 28, true);
        const elen = dv.getUint16(p + 30, true);
        const clen = dv.getUint16(p + 32, true);
        const lho = dv.getUint32(p + 42, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
        entries.set(name, { method, csize, usize, lho });
        p += 46 + nlen + elen + clen;
      }
      async function read(name) {
        const e = entries.get(name);
        if (!e) return null;
        if (e.usize > MAX_ENTRY_BYTES || e.csize > MAX_ENTRY_BYTES) throw new Error("too-big");
        const n2 = dv.getUint16(e.lho + 26, true);
        const x2 = dv.getUint16(e.lho + 28, true);
        const start = e.lho + 30 + n2 + x2;
        const raw = u8.subarray(start, start + e.csize);
        if (e.method === 0) return raw.slice();
        if (e.method === 8 && typeof DecompressionStream !== "undefined") {
          const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          return new Uint8Array(await new Response(stream).arrayBuffer());
        }
        throw new Error("unsupported-zip");
      }
      return { names: [...entries.keys()], read };
    }

  window.BLTZip = { buildZip, readZip, crc32 };
})();

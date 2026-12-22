import * as pako from "pako";

export const FIRMWARE_ARCHIVE_SUFFIX = ".tar.gz";

const TAR_BLOCK_SIZE = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function truncateUtf8(value: string, maxBytes: number): string {
  if (encoder.encode(value).length <= maxBytes) return value;
  let result = "";
  for (const char of value) {
    if (encoder.encode(result + char).length > maxBytes) break;
    result += char;
  }
  return result;
}

function writeAscii(target: Uint8Array, offset: number, value: string) {
  const bytes = encoder.encode(value);
  target.set(bytes.subarray(0, target.length - offset), offset);
}

function writeOctal(
  target: Uint8Array,
  offset: number,
  length: number,
  value: number,
) {
  const text = value.toString(8).padStart(length - 1, "0").slice(-(length - 1));
  writeAscii(target, offset, `${text}\0`);
}

function readString(target: Uint8Array, offset: number, length: number) {
  const slice = target.subarray(offset, offset + length);
  const end = slice.indexOf(0);
  return decoder.decode(end === -1 ? slice : slice.subarray(0, end));
}

/** 创建单文件 ustar tar 包，文件名放在 name 字段（过长时截断保留扩展名）。 */
function createTar(entryName: string, data: Uint8Array): Uint8Array {
  const normalized =
    entryName.replace(/^\/+/, "").replace(/\\/g, "/") || "firmware.bin";
  let safeName = normalized;
  if (encoder.encode(safeName).length > 100) {
    const ext = ".bin";
    const base = safeName.replace(/\.bin$/i, "");
    safeName = `${truncateUtf8(base, 100 - ext.length)}${ext}`;
  }

  const header = new Uint8Array(TAR_BLOCK_SIZE);
  writeAscii(header, 0, safeName);
  writeAscii(header, 100, "0000644\0"); // mode
  writeAscii(header, 108, "0000000\0"); // uid
  writeAscii(header, 116, "0000000\0"); // gid
  writeOctal(header, 124, 12, data.length);
  writeOctal(header, 136, 12, Math.floor(Date.now() / 1000));
  header.fill(0x20, 148, 156); // checksum 占位为空格
  header[156] = 0x30; // typeflag: 普通文件
  writeAscii(header, 257, "ustar\0");
  writeAscii(header, 263, "00");

  let checksum = 0;
  for (const byte of header) checksum += byte;
  writeAscii(header, 148, checksum.toString(8).padStart(6, "0").slice(-6));
  header[154] = 0;
  header[155] = 0x20;

  const paddingLength =
    (TAR_BLOCK_SIZE - (data.length % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE;
  const archive = new Uint8Array(
    TAR_BLOCK_SIZE +
      data.length +
      paddingLength +
      TAR_BLOCK_SIZE * 2, // 两个全零块标记归档结束
  );
  archive.set(header, 0);
  archive.set(data, TAR_BLOCK_SIZE);
  return archive;
}

/** 从 tar 包中取出第一个普通文件的字节内容。 */
function parseTarFirstFile(tar: Uint8Array): Uint8Array | null {
  let offset = 0;
  while (offset + TAR_BLOCK_SIZE <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK_SIZE);
    if (header.every((byte) => byte === 0)) return null;

    const sizeText = readString(header, 124, 12).trim();
    const size = Number.parseInt(sizeText, 8);
    if (!Number.isFinite(size) || size < 0) return null;

    const dataStart = offset + TAR_BLOCK_SIZE;
    const dataEnd = dataStart + size;
    if (dataEnd > tar.length) return null;

    const typeflag = header[156];
    if (typeflag === 0x30 || typeflag === 0) {
      return tar.slice(dataStart, dataEnd);
    }
    offset = dataStart + Math.ceil(size / TAR_BLOCK_SIZE) * TAR_BLOCK_SIZE;
  }
  return null;
}

/** 浏览器端把固件 .bin 压缩为单文件 tar.gz。 */
export async function compressFirmwareFile(file: File): Promise<File> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const tar = createTar(file.name, bytes);
  const compressed = pako.gzip(tar, { level: 6 });
  return new File([compressed], `${file.name}${FIRMWARE_ARCHIVE_SUFFIX}`, {
    type: "application/gzip",
  });
}

export function isFirmwareArchiveFileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(FIRMWARE_ARCHIVE_SUFFIX);
}

/** 浏览器端解压 tar.gz；非 gzip 数据（兼容历史未压缩 .bin）原样返回。 */
export function decompressFirmwareArchive(data: Uint8Array): Uint8Array {
  if (data.length < 2 || data[0] !== 0x1f || data[1] !== 0x8b) {
    return data;
  }
  try {
    const tar = pako.ungzip(data);
    const firmware = parseTarFirstFile(tar);
    if (!firmware) throw new Error("压缩包中没有可用的固件文件");
    return firmware;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "未知压缩包格式";
    throw new Error(`解压固件失败：${message}`);
  }
}

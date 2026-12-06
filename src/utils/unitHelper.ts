/**
 * 将表示数据大小的字符串（如 '1.5MB', '128*1024gb'）转换为字节数。
 */
export function stringToBytes(str: string): number {
  if (typeof str !== "string" || str.length === 0) {
    return 0;
  }
  const units: { [key: string]: number } = {
    b: 1,
    byte: 1,
    bytes: 1,
    k: 1024,
    kb: 1024,
    kib: 1024,
    kilobyte: 1024,
    m: 1024 ** 2,
    mb: 1024 ** 2,
    mib: 1024 ** 2,
    megabyte: 1024 ** 2,
    g: 1024 ** 3,
    gb: 1024 ** 3,
    gib: 1024 ** 3,
    gigabyte: 1024 ** 3,
    t: 1024 ** 4,
    tb: 1024 ** 4,
    tib: 1024 ** 4,
    terabyte: 1024 ** 4,
    p: 1024 ** 5,
    pb: 1024 ** 5,
    pib: 1024 ** 5,
    petabyte: 1024 ** 5,
  };

  const cleanStr = str.toLowerCase().replace(/,/g, "").replace(/\s/g, "");
  const unitKeys = Object.keys(units).sort((a, b) => b.length - a.length);
  const unitRegex = new RegExp(`(${unitKeys.join("|")})$`);

  let unit = "b";
  let numericPart = cleanStr;

  const match = cleanStr.match(unitRegex);
  if (match) {
    unit = match[1];
    numericPart = cleanStr.substring(0, cleanStr.length - unit.length);
  }

  if (numericPart === "") {
    numericPart = "1";
  }

  // Safe arithmetic: only plain numbers (incl. scientific notation) joined by '*' are allowed.
  // Never evaluate backend-provided strings as code.
  const NUMBER_PATTERN = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/;
  const factors = numericPart.split("*");
  let value = 1;
  for (const factor of factors) {
    if (!NUMBER_PATTERN.test(factor)) {
      return 0;
    }
    value *= Number(factor);
  }

  if (!Number.isFinite(value)) {
    return 0;
  }

  const multiplier = units[unit];
  return Math.round(value * multiplier);
}

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB"] as const;

function trimTrailingZeros(numStr: string): string {
  return numStr.replace(/\.0+$/, "").replace(/(\.\d*?[1-9])0+$/, "$1");
}

function splitBytes(bytes: number): { value: number; unitIndex: number; unit: string } {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return { value: 0, unitIndex: 0, unit: "B" };
  }
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  return { value: size, unitIndex, unit: BYTE_UNITS[unitIndex] };
}

function formatCompactSizeValue(value: number, unitIndex: number): string {
  if (unitIndex === 0) return `${Math.round(value)}`;
  if (value >= 100) return `${Math.round(value)}`;
  if (value >= 10) return trimTrailingZeros(value.toFixed(1));
  return trimTrailingZeros(value.toFixed(2));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const { value: size, unitIndex, unit } = splitBytes(bytes);

  if (unitIndex === 0) {
    return `${Math.round(size)} ${unit}`;
  } else if (unitIndex >= 2 && bytes >= 1024 ** 3) {
    return `${size.toFixed(2)} ${unit}`;
  } else if (size > 99.99) {
    return `${size.toFixed(1)} ${unit}`;
  } else {
    return `${size.toFixed(2)} ${unit}`;
  }
}

/**
 * 智能紧凑格式化「已用 / 总量」，避免窄卡片列双单位过长挤压：
 * - 同数量级合并单位：24.7 / 64 GB、1.37 / 3.5 TB
 * - 跨数量级精简小数：251 MB / 8 GB、785 GB / 2 TB
 */
export function formatUsedTotalBytes(used: number, total: number): string {
  const safeUsed = Number.isFinite(used) && used > 0 ? used : 0;
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  if (safeTotal <= 0) {
    return formatBytes(safeUsed);
  }

  const totalParts = splitBytes(safeTotal);
  const totalText = formatCompactSizeValue(totalParts.value, totalParts.unitIndex);

  if (safeUsed <= 0) {
    return `0 / ${totalText} ${totalParts.unit}`;
  }

  const usedParts = splitBytes(safeUsed);
  if (usedParts.unitIndex === totalParts.unitIndex) {
    const usedText = formatCompactSizeValue(usedParts.value, usedParts.unitIndex);
    return `${usedText} / ${totalText} ${totalParts.unit}`;
  }

  // Cross-unit (e.g. 780GB / 3.44TB, 803GB / 22.6TB): attach units tightly so
  // 4-column fullscreen cards never clip the trailing TB/GB unit.
  const usedText = formatCompactSizeValue(usedParts.value, usedParts.unitIndex);
  return `${usedText}${usedParts.unit} / ${totalText}${totalParts.unit}`;
}

/**
 * 解析到期时间：空值、0/-1 哨兵值、Go 零时 (0001-01-01) 均视为未设置到期时间 (返回 null)。
 */
export function resolveExpireTimestamp(
  iso: string | number | null | undefined
): number | null {
  if (iso == null) return null;
  const raw = String(iso).trim();
  if (!raw) return null;

  if (/^-?\d+$/.test(raw)) {
    const n = Number(raw);
    if (n <= 0) return null;
    return n < 1e12 ? n * 1000 : n;
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnlyMatch) {
    const y = Number(dateOnlyMatch[1]);
    if (y <= 1971) return null;
    const m = Number(dateOnlyMatch[2]) - 1;
    const d = Number(dateOnlyMatch[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const ts = Date.parse(raw);
  if (Number.isNaN(ts) || ts <= 0) return null;
  if (new Date(ts).getUTCFullYear() <= 1971) return null;
  return ts;
}

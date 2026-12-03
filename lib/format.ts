export function usdCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const digits = millions >= 10 ? 0 : 1;
    return `${sign}$${millions.toFixed(digits)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${Math.round(abs / 1000)}K`;
  }
  return `${sign}$${abs.toFixed(0)}`;
}

export function usd(value: number, digits = 2): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function usdWhole(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function percent(ratio: number, digits = 1): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function tonnes(value: number, digits = 1): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function signedTonnes(value: number): string {
  const body = tonnes(Math.abs(value));
  return value < 0 ? `−${body}` : body;
}

export function truncateAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 4)}…${address.slice(-3)}`;
}

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(dateInput: Date | string) {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const deltaMs = date.getTime() - Date.now();
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  const thresholds: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.34524, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"]
  ];

  let value = deltaMs / 1000;
  let unit: Intl.RelativeTimeFormatUnit = "second";

  for (const [threshold, nextUnit] of thresholds) {
    if (Math.abs(value) < threshold) {
      unit = nextUnit;
      break;
    }
    value /= threshold;
    unit = nextUnit;
  }

  return rtf.format(Math.round(value), unit);
}

export function shortenSecret(value: string) {
  if (value.length <= 12) {
    return value;
  }

  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

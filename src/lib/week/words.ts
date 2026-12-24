import { weekEnd } from "@/domain";

const HOUR = 3_600_000;

const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** What is left of a week, in plain words. Never promises more than there is. */
export function timeLeft(week: string, now: Date): string {
  const hours = Math.floor((weekEnd(week).getTime() - now.getTime()) / HOUR);
  if (hours < 0) return "Just closed";
  if (hours < 1) return "Last hour";
  return hours < 24 ? `${many(hours, "hour")} left` : `${many(Math.floor(hours / 24), "day")} left`;
}

/** 1st, 2nd, 3rd, 11th, 21st. */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

export const recordOf = ({ wins, duels }: { wins: number; duels: number }) => `won ${wins} of ${duels}`;

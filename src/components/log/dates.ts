/** Day keys as words. Always UTC: a key is already a local calendar day. */
const at = (day: string) => new Date(`${day}T00:00:00Z`);

const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** "Thursday 12 November" */
export const longDay = (day: string) => LONG.format(at(day)).replace(",", "");
/** "12 November" */
export const shortDay = (day: string) => SHORT.format(at(day));
/** "November 2026", from "2026-11". */
export const monthName = (month: string) => MONTH.format(at(`${month}-01`));

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

import { resolve } from "node:path";

export const port =
	Number.parseInt(process.env.RANKWRANGLER_PORT || "", 10) || 3303;
export const r = (...args: string[]) =>
	resolve(import.meta.dirname, "..", ...args);
export const isDev = process.env.NODE_ENV !== "production";

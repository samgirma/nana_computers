import { env } from "@/lib/env";
import { getTelegramInitData } from "@/lib/telegram";

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const url = `${env.API_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init.headers);

  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const initData = getTelegramInitData();
  if (initData) {
    headers.set("Authorization", `tma ${initData}`);
  }

  const res = await fetch(url, { ...init, headers });
  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      (json && typeof json.error === "string" && json.error) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }

  return json as T;
}

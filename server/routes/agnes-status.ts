import type { Context } from "hono";
import { getAgnesStatus } from "../lib/agnesHealth.js";
import { agnesKey } from "../lib/aiKeys.js";

export async function agnesStatusRoute(c: Context) {
  const force = c.req.query("force") === "1";
  const status = await getAgnesStatus(agnesKey(c), { force });
  return c.json(status, status.available ? 200 : 503);
}

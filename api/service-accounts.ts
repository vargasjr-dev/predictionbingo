import type { IncomingMessage, ServerResponse } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../server/auth.js";
import { connectSql } from "../server/sql.js";
import { identifyService, manageServices } from "../server/service-accounts.js";

export default async function handler(req: IncomingMessage & { body: unknown }, res: ServerResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  function send(status: number, body: unknown) {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  }

  try {
    if (req.method === "GET") {
      const service = await identifyService(connectSql(), req.headers.authorization);
      return service ? send(200, service) : send(401, { error: "Invalid service key." });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return send(405, {});
    }
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415, {});
    if (req.headers.authorization || req.headers["sec-fetch-site"] === "cross-site") return send(403, {});
    const session = await getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) });
    const result = await manageServices(connectSql(), session?.user.id, req.body);
    return send(result.status, result.body);
  } catch {
    return send(500, { error: "Service accounts are unavailable. Try again." });
  }
}

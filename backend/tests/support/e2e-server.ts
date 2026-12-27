/**
 * Backend for the browser tests: the real app on port 5101, plus a control
 * port that signs test tokens and cuts connections. Never part of a build.
 */
import { createServer } from "node:http";
import { signToken, startTestServer } from "./harness.js";

// Every test user shares one address here, so the per-address limit is lifted.
const server = await startTestServer(5101, "http://localhost:5183", 10_000);

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const user = url.searchParams.get("user") ?? "";
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (url.pathname === "/token") return res.end(signToken(`user_${user}`, { azp: "http://localhost:5183" }));
  if (url.pathname === "/drop") return res.end(String(server.dropConnections(user)));
  res.statusCode = 404;
  res.end();
}).listen(5102, () => console.log("ready"));

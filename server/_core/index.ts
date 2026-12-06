import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { seedDemoContent } from "../brick/seed";
import { createContext } from "./context";
import { getStore } from "../store";
import { subscribeRoom } from "../roomEvents";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  try {
    const store = await getStore();
    await seedDemoContent(store);
  } catch (error) {
    // The app still boots without demo data; the UI shows a retryable error.
    console.error("[startup] Could not seed demo content:", error);
  }
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.get("/api/rooms/:code/events", (req, res) => {
    const code = String(req.params.code ?? "").trim().toUpperCase();
    if (!/^[A-Z2-9]{3,12}$/.test(code)) {
      res.status(400).json({ error: "Invalid room code" });
      return;
    }
    res.status(200);
    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.write(`retry: 5000\nevent: ready\ndata: ${JSON.stringify({ code })}\n\n`);
    const unsubscribe = subscribeRoom(code, res);
    const keepAlive = setInterval(() => {
      try {
        res.write(": keep-alive\n\n");
      } catch {
        // The close handler below removes the client.
      }
    }, 20_000);
    req.on("close", () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });

import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { AppModule } from "./app.module";

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const addrs: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === "IPv4" && !info.internal) {
        addrs.push(info.address);
      }
    }
  }
  return addrs;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["error", "warn", "log"],
  });

  app.enableCors({ origin: true });
  app.useBodyParser("json", { limit: "20mb" });

  // Serve compiled React SPA in dist/public
  const publicDir = path.resolve(__dirname, "..", "public");
  if (fs.existsSync(publicDir)) {
    app.useStaticAssets(publicDir);
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === "GET" && !req.path.startsWith("/api")) {
        const indexPath = path.join(publicDir, "index.html");
        if (fs.existsSync(indexPath)) {
          return res.sendFile(indexPath);
        }
      }
      next();
    });
  }

  const port = Number(process.env.PORT || 8765);
  const host = process.env.HOST || "0.0.0.0";
  await app.listen(port, host);

  const projectRoot = path.resolve(__dirname, "..", "..");
  const dbPath = process.env.DB_PATH || path.join(projectRoot, "data", "study_progress.db");

  console.log("");
  console.log("================================================================");
  console.log(" 📚 多题库刷题与模拟考试系统（NestJS + React + SQLite）已启动");
  console.log(` 🌐 本机访问：http://localhost:${port}`);
  for (const ip of getLanAddresses()) {
    console.log(` 📱 局域网/手机：http://${ip}:${port}`);
  }
  console.log(` 💾 SQLite 数据文件：${dbPath}`);
  console.log("================================================================");
  console.log("");
}

bootstrap();

import { Injectable, OnModuleInit, NotFoundException } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";

@Injectable()
export class BankService implements OnModuleInit {
  private bankData: any = null;
  private readonly jsonPath: string;

  constructor() {
    const projectRoot = path.resolve(__dirname, "..", "..", "..");
    this.jsonPath = process.env.BANK_JSON_PATH || path.join(projectRoot, "data", "bank_data.json");
  }

  onModuleInit() {
    this.reload();
  }

  reload() {
    if (!fs.existsSync(this.jsonPath)) {
      throw new NotFoundException(
        `题库文件不存在：${this.jsonPath}，请先运行 python3 build_bank.py`,
      );
    }
    const raw = fs.readFileSync(this.jsonPath, "utf-8");
    this.bankData = JSON.parse(raw);
    return {
      ok: true,
      totalQuestions: this.bankData?.meta?.totalQuestions ?? 0,
      totalFlashcards: this.bankData?.meta?.totalFlashcards ?? 0,
      totalSets: this.bankData?.meta?.totalSets ?? 0,
    };
  }

  getAll() {
    if (!this.bankData) this.reload();
    return this.bankData;
  }

  getMeta() {
    if (!this.bankData) this.reload();
    return this.bankData.meta;
  }
}

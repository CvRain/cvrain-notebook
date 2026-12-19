import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module";
import { BankModule } from "./bank/bank.module";
import { ProgressModule } from "./progress/progress.module";

@Module({
  imports: [DatabaseModule, BankModule, ProgressModule],
})
export class AppModule {}

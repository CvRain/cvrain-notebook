import { Controller, Get, Post } from "@nestjs/common";
import { BankService } from "./bank.service";

@Controller("api/bank")
export class BankController {
  constructor(private readonly bankService: BankService) {}

  @Get()
  getBank() {
    return this.bankService.getAll();
  }

  @Get("meta")
  getMeta() {
    return this.bankService.getMeta();
  }

  @Post("reload")
  reloadBank() {
    return this.bankService.reload();
  }
}

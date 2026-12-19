import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import {
  ProgressService,
  AnswerDto,
  LegacyStatePayload,
  MockAttemptDto,
} from "./progress.service";

@Controller("api/progress")
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get()
  getSnapshot() {
    return this.progressService.getSnapshot();
  }

  @Post("answer")
  recordAnswer(@Body() dto: AnswerDto) {
    return this.progressService.recordAnswer(dto);
  }

  @Delete("wrong/:qid")
  removeWrong(@Param("qid") qid: string) {
    return this.progressService.removeWrong(qid);
  }

  @Put("bookmark/:qid")
  setBookmark(@Param("qid") qid: string, @Body() body: { bookmarked: boolean }) {
    return this.progressService.setBookmark(qid, !!body?.bookmarked);
  }

  @Put("note/:qid")
  setNote(@Param("qid") qid: string, @Body() body: { content: string }) {
    return this.progressService.setNote(qid, body?.content ?? "");
  }

  @Put("flashcard/:fcId")
  setFlashcard(@Param("fcId") fcId: string, @Body() body: { status: string }) {
    return this.progressService.setFlashcard(fcId, body?.status);
  }

  @Put("session")
  saveSession(@Body() body: { lastSession: any }) {
    return this.progressService.saveLastSession(body?.lastSession ?? null);
  }

  @Get("attempts")
  getAttempts(@Query("limit") limit?: string) {
    return this.progressService.getAttempts(limit ? Number(limit) : 50);
  }

  @Get("mock-attempts")
  getMockAttempts(@Query("bankId") bankId?: string, @Query("limit") limit?: string) {
    return this.progressService.getMockAttempts(bankId, limit ? Number(limit) : 50);
  }

  @Post("mock-attempts")
  saveMockAttempt(@Body() dto: MockAttemptDto) {
    return this.progressService.saveMockAttempt(dto);
  }

  @Delete("mock-attempts/:id")
  removeMockAttempt(@Param("id") id: string) {
    return this.progressService.removeMockAttempt(id);
  }

  @Post("import")
  importState(@Body() body: { data: LegacyStatePayload; merge?: boolean }) {
    const data = body?.data ?? (body as unknown as LegacyStatePayload);
    const merge = body?.merge !== undefined ? !!body.merge : true;
    return this.progressService.importState(data, merge);
  }

  @Delete()
  resetAll() {
    return this.progressService.resetAll();
  }
}

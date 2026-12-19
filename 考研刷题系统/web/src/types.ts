export type QuestionType =
  | "single"
  | "multi"
  | "judge"
  | "fill"
  | "match"
  | "term"
  | "code_read"
  | "calc"
  | "short"
  | "programming"
  | "essay"
  | "comprehensive";

export interface BankMeta {
  id: string;
  name: string;
  shortName: string;
  course: string;
  description: string;
  source: string;
  standalone: boolean;
  subjectIds: string[];
  totalQuestions: number;
  totalSets: number;
}

export interface SubjectMeta {
  id: string;
  bankId: string;
  course: string;
  name: string;
  shortName: string;
  color: string;
  desc: string;
}

export interface QuestionOption {
  key: string;
  html: string;
  text: string;
}

export interface MatchData {
  left: { num: string; html: string }[];
  right: { key: string; html: string }[];
}

export interface Question {
  id: string;
  setId: string;
  setTitle: string;
  examKind: "chapter" | "mock" | "other";
  subjectId: string;
  subjectName: string;
  bankId: string;
  localNo: number;
  section: string;
  type: QuestionType;
  typeLabel: string;
  score: number | null;
  stemHtml: string;
  stemText: string;
  options: QuestionOption[] | null;
  matchData: MatchData | null;
  blankCount: number;
  answerKey: string | string[] | boolean | Record<string, string> | null;
  answerHtml: string;
  answerPlain: string;
  correctionHtml: string;
  blanks: string[] | null;
  analysisHtml: string;
  sourceFile: string;
  topicCode?: string;
  topicTitle?: string;
  chapterCode?: string;
  chapterTitle?: string;
}

export interface QuestionSet {
  id: string;
  subjectId: string;
  subjectName: string;
  bankId: string;
  examKind: "chapter" | "mock" | "other";
  title: string;
  scope: string;
  questionCount: number;
  questionIds: string[];
  hasKnowledge: boolean;
  sourceFile: string;
}

export interface Flashcard {
  id: string;
  setId: string;
  subjectId: string;
  subjectName: string;
  chapterTitle: string;
  term: string;
  termHtml: string;
  defHtml: string;
  defText: string;
}

export interface KnowledgeItem {
  setId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  scope: string;
  knowmap: string[];
  contrasts: {
    title: string;
    headers: string[];
    rows: string[][];
  }[];
  termCount: number;
}

export interface PastExam {
  id: string;
  year: string;
  subject: string;
  title: string;
  isRecall: boolean;
  content: string;
}

export interface BankData {
  meta: {
    title: string;
    totalSets: number;
    totalQuestions: number;
    totalFlashcards: number;
    totalKnowledge: number;
    totalPastExams: number;
    bySubject: Record<string, number>;
    byType: Record<string, number>;
    byBank: Record<string, number>;
    banks: BankMeta[];
    defaultBankId: string;
    subjects: SubjectMeta[];
    typeLabels: Record<string, string>;
  };
  sets: QuestionSet[];
  questions: Question[];
  flashcards: Flashcard[];
  knowledge: KnowledgeItem[];
  pastExams: PastExam[];
}

export type OutcomeStatus = "ok" | "err" | "fuzzy";
export type FlashcardStatus = "mastered" | "fuzzy" | "forgot";

export interface QuestionRecord {
  status: OutcomeStatus;
  attempts: number;
  wrongCount: number;
  lastAt: number;
}

export interface LastSession {
  title: string;
  qids: string[];
  index: number;
  mode: "practice" | "recite";
  bankId?: string;
}

export interface ProgressSnapshot {
  records: Record<string, QuestionRecord>;
  wrongBook: Record<string, boolean>;
  bookmarks: Record<string, boolean>;
  notes: Record<string, string>;
  flashcards: Record<string, FlashcardStatus>;
  daily: Record<string, number>;
  lastSession: LastSession | null;
  meta?: {
    dbPath?: string;
    totalAttemptLogs?: number;
  };
}

export type ViewName =
  | "dashboard"
  | "banks"
  | "chapters"
  | "custom"
  | "mock"
  | "reviews"
  | "wrong"
  | "bookmarks"
  | "flashcards"
  | "knowledge"
  | "past"
  | "quiz"
  | "search";

export interface QuizSessionAnswer {
  userVal: any;
  revealed: boolean;
  gradedStatus: OutcomeStatus | null;
  draft: string;
}

export interface QuizSession {
  title: string;
  qids: string[];
  index: number;
  mode: "practice" | "recite" | "exam";
  examSubmitted: boolean;
  attemptId?: string;
  bankId?: string;
  returnView: ViewName;
  startedAt: number;
  elapsedSec: number;
  countdownSec: number;
  answers: Record<string, QuizSessionAnswer>;
  showSheet: boolean;
}

export interface StartQuizOptions {
  title: string;
  questionIds: string[];
  mode?: "practice" | "recite" | "exam";
  examMinutes?: number;
  returnView?: ViewName;
  startIndex?: number;
  bankId?: string;
}

export interface SavedMockAnswer {
  userVal: unknown;
  gradedStatus: OutcomeStatus | null;
  draft?: string;
}

export interface MockAttempt {
  id: string;
  bankId: string;
  title: string;
  qids: string[];
  answers: Record<string, SavedMockAnswer>;
  elapsedSec: number;
  durationSec: number;
  correctCount: number;
  objectiveCount: number;
  score: number;
  maxScore: number;
  createdAt: number;
}

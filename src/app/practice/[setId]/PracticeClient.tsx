"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AnswerButton, getAnswerState } from "@/components/training/AnswerButton";
import { TrainingProgress } from "@/components/training/TrainingProgress";
import { WordResultsTable, type WordResult } from "@/components/training/WordResultsTable";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import {
  FlashcardAnswer,
  TrainingDirection,
  TrainingMode,
  type AnswerResult,
  type ITrainingApi,
  type Question,
  type Summary,
} from "@/features/training/contract";
import { DIRECTION_LABELS, MODE_HINTS, MODE_LABELS, describeAnswer } from "@/features/training/practice-ui";
import { ApiError } from "@/features/api/request-json";
import { TrainingApiClient } from "@/features/training/training-api-client";

/*Course project: the UI depends only on ITrainingApi. TrainingApiClient is the Remote Proxy that turns each call
  into an HTTP request to the ApiServer, where the TrainingService (Facade) runs Strategy, State and Observer*/
const api: ITrainingApi = new TrainingApiClient();

type Phase =
  | { kind: "setup" }
  | { kind: "question"; question: Question; revealed: boolean }
  | { kind: "checked"; question: Question; selected: string; result: AnswerResult }
  | { kind: "finished"; summary: Summary };

type Progress = { answered: number; total: number };

const MODE_OPTIONS = Object.values(TrainingMode).map((value) => ({ value, label: MODE_LABELS[value], hint: MODE_HINTS[value] }));

const DIRECTION_OPTIONS = Object.values(TrainingDirection).map((value) => ({ value, label: DIRECTION_LABELS[value] }));

function isFlashcard(question: Question): boolean {
  return question.back !== null;
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

type PracticeClientProps = {
  wordSetId: string;
  title: string;
  /*The mode and direction of the unfinished session of this set, so that starting with them resumes it*/
  initialMode: TrainingMode;
  initialDirection: TrainingDirection;
};

export function PracticeClient({ wordSetId, title, initialMode, initialDirection }: PracticeClientProps) {
  const [mode, setMode] = useState<TrainingMode>(initialMode);
  const [direction, setDirection] = useState<TrainingDirection>(initialDirection);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "setup" });
  const [progress, setProgress] = useState<Progress>({ answered: 0, total: 0 });
  /*Answers given on this page. The summary shows them as a table when they cover the whole session*/
  const [results, setResults] = useState<WordResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /*The state above changes only after a render, the ref stops a second click that comes before it*/
  const running = useRef(false);

  /*Runs one user action: blocks double clicks and shows the server's message on failure*/
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  /*The server decides where the session is: a finished session shows the summary, otherwise the current question*/
  async function showCurrent(id: string) {
    const summary = await api.getSummary(id);
    setProgress({ answered: summary.answered, total: summary.total });
    if (summary.status === "completed") {
      setPhase({ kind: "finished", summary });
      return;
    }
    setPhase({ kind: "question", question: await api.getQuestion(id), revealed: false });
  }

  const start = () =>
    run(async () => {
      const id = await api.startSession(wordSetId, mode, direction);
      setSessionId(id);
      setResults([]);
      await showCurrent(id);
    });

  const submit = (id: string, question: Question, answer: string) =>
    run(async () => {
      try {
        const result = await api.submitAnswer(id, answer);
        setProgress((current) => ({ ...current, answered: current.answered + 1 }));
        setResults((current) => [
          ...current,
          {
            wordId: question.wordId,
            prompt: question.prompt,
            answer: describeAnswer(question, answer),
            correctAnswer: result.correctAnswer,
            isCorrect: result.isCorrect,
          },
        ]);
        setPhase({ kind: "checked", question, selected: answer, result });
      } catch (failure) {
        if (!(failure instanceof ApiError) || failure.status !== 409) throw failure;
        /*The State pattern rejected the answer: the word was answered before the page was reloaded,
          or the session is over. Moving on fails in the second case, then showCurrent shows the summary*/
        await api.nextQuestion(id).catch(() => undefined);
        await showCurrent(id);
      }
    });

  const next = (id: string) =>
    run(async () => {
      await api.nextQuestion(id);
      await showCurrent(id);
    });

  const restart = (id: string) =>
    run(async () => {
      await api.restartSession(id);
      setResults([]);
      await showCurrent(id);
    });

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <Link href={`/word-sets/${wordSetId}`} className="mb-6 inline-block text-sm font-medium text-blue-600 hover:underline">
        &larr; Back to the set
      </Link>

      {error && (
        <p role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {phase.kind === "setup" && (
        <SetupForm
          title={title}
          mode={mode}
          direction={direction}
          busy={busy}
          onModeChange={setMode}
          onDirectionChange={setDirection}
          onStart={start}
        />
      )}

      {sessionId && (phase.kind === "question" || phase.kind === "checked") && (
        <>
          <TrainingProgress
            title={title}
            current={Math.min(progress.answered + (phase.kind === "question" ? 1 : 0), progress.total)}
            total={progress.total}
          />

          <div className="mb-8 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isFlashcard(phase.question) ? "Do you know this word?" : "Select the correct translation"}
            </h3>
            <h1 className="text-4xl font-bold text-slate-900 sm:text-5xl">{phase.question.prompt}</h1>
            {isFlashcard(phase.question) && (phase.kind === "checked" || phase.revealed) && (
              <p className="mt-6 border-t border-slate-100 pt-6 text-2xl font-medium text-slate-600">{phase.question.back}</p>
            )}
          </div>

          {phase.kind === "question" && !isFlashcard(phase.question) && (
            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {phase.question.options.map((option, index) => (
                <AnswerButton
                  key={`${option}-${index}`}
                  option={option}
                  state="idle"
                  onSelect={(answer) => submit(sessionId, phase.question, answer)}
                />
              ))}
            </div>
          )}

          {phase.kind === "question" && isFlashcard(phase.question) && (
            <div className="mb-8 flex justify-center gap-3">
              {phase.revealed ? (
                <>
                  <Button variant="secondary" disabled={busy} onClick={() => submit(sessionId, phase.question, FlashcardAnswer.UNKNOWN)}>
                    I didn&apos;t know it
                  </Button>
                  <Button disabled={busy} onClick={() => submit(sessionId, phase.question, FlashcardAnswer.KNOWN)}>
                    I knew it
                  </Button>
                </>
              ) : (
                <Button onClick={() => setPhase({ ...phase, revealed: true })}>Show answer</Button>
              )}
            </div>
          )}

          {phase.kind === "checked" && (
            <>
              {!isFlashcard(phase.question) && (
                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {phase.question.options.map((option, index) => (
                    <AnswerButton
                      key={`${option}-${index}`}
                      option={option}
                      state={getAnswerState(option, phase.selected, phase.result.correctAnswer)}
                      onSelect={() => undefined}
                    />
                  ))}
                </div>
              )}
              <div aria-live="polite" className="mb-6 text-center text-sm font-medium">
                {phase.result.isCorrect ? (
                  <span className="text-green-700">Correct!</span>
                ) : (
                  <span className="text-red-700">The answer is «{phase.result.correctAnswer}».</span>
                )}
              </div>
              <div className="flex justify-between">
                <Button variant="ghost" disabled={busy} onClick={() => restart(sessionId)}>
                  Restart
                </Button>
                <Button disabled={busy} onClick={() => next(sessionId)}>
                  {progress.answered >= progress.total ? "Finish" : "Next word"}
                </Button>
              </div>
            </>
          )}
        </>
      )}

      {sessionId && phase.kind === "finished" && (
        <div>
          <h2 className="mb-2 text-center text-3xl font-bold text-slate-900">Training complete!</h2>
          <p className="mb-8 text-center text-slate-600">{title}</p>
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard label="Words" value={String(phase.summary.total)} />
            <StatCard label="Answered" value={String(phase.summary.answered)} />
            <StatCard label="Correct" value={String(phase.summary.correct)} />
            <StatCard label="Accuracy" value={`${phase.summary.accuracy}%`} />
          </div>
          {/*After a page reload the earlier answers are not on the page, then only the numbers above are shown*/}
          {results.length > 0 && results.length === phase.summary.answered && <WordResultsTable results={results} />}
          <div className="flex justify-center gap-3">
            <Button asChild variant="secondary" href={`/word-sets/${wordSetId}`}>
              Back to the set
            </Button>
            <Button disabled={busy} onClick={() => restart(sessionId)}>
              Practice again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

type SetupFormProps = {
  title: string;
  mode: TrainingMode;
  direction: TrainingDirection;
  busy: boolean;
  onModeChange: (mode: TrainingMode) => void;
  onDirectionChange: (direction: TrainingDirection) => void;
  onStart: () => void;
};

/*Strategy is chosen here: the mode picks QuizModeStrategy or FlashcardModeStrategy on the server*/
function SetupForm({ title, mode, direction, busy, onModeChange, onDirectionChange, onStart }: SetupFormProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="mb-1 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mb-6 text-sm text-slate-500">
        Choose how to practice. An unfinished session with the same mode and direction continues where you stopped,
        another choice starts a new session.
      </p>

      <fieldset className="mb-6">
        <legend className="mb-2 text-sm font-semibold text-slate-700">Mode</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {MODE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer rounded-lg border-2 p-4 ${mode === option.value ? "border-slate-900 bg-slate-50" : "border-slate-200"}`}
            >
              <input
                type="radio"
                name="mode"
                value={option.value}
                checked={mode === option.value}
                onChange={() => onModeChange(option.value)}
                className="sr-only"
              />
              <span className="block font-medium text-slate-900">{option.label}</span>
              <span className="block text-sm text-slate-500">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mb-6">
        <legend className="mb-2 text-sm font-semibold text-slate-700">Direction</legend>
        <div className="flex flex-wrap gap-3">
          {DIRECTION_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer rounded-md border-2 px-4 py-2 text-sm font-medium ${direction === option.value ? "border-slate-900 bg-slate-50 text-slate-900" : "border-slate-200 text-slate-600"}`}
            >
              <input
                type="radio"
                name="direction"
                value={option.value}
                checked={direction === option.value}
                onChange={() => onDirectionChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Button disabled={busy} onClick={onStart}>
        {busy ? "Starting..." : "Start practice"}
      </Button>
    </div>
  );
}

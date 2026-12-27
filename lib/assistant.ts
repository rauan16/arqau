import { api, type CopilotResponse } from "./api";

/** After this long the browser stops waiting. The server gives up on the AI after 25 s. */
export const ANSWER_LIMIT_MS = 40_000;
/** The server accepts this many earlier questions. */
const PREVIOUS = 3;

export interface Turn {
  id: number;
  question: string;
  state: "waiting" | "answered" | "failed" | "timeout" | "stopped";
  reply?: CopilotResponse;
  error?: unknown;
}

/**
 * The conversation of this visit. It lives in memory only: it survives moving
 * between pages and ends with a reload, a sign-out or another account.
 */
interface Conversation {
  owner: string | null;
  turns: Turn[];
}

const EMPTY: Conversation = { owner: null, turns: [] };
let current = EMPTY;
let nextId = 1;
let running: { stop: (state: "stopped" | "timeout") => void } | null = null;
/** A question passed from another page while an answer was on its way. */
let queued: string | null = null;
const listeners = new Set<() => void>();

function set(next: Conversation) {
  current = next;
  listeners.forEach((listener) => listener());
}

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const getConversation = () => current;
export const getServerConversation = () => EMPTY;

export function clearConversation() {
  queued = null;
  running?.stop("stopped");
  set(EMPTY);
}

/** Another account never sees the conversation of the one before it. */
export function openConversation(owner: string) {
  if (current.owner === owner) return;
  clearConversation();
  set({ owner, turns: [] });
}

export const isWaiting = (conversation: Conversation) => conversation.turns.some((turn) => turn.state === "waiting");

export const stopWaiting = () => running?.stop("stopped");

const change = (id: number, result: Partial<Turn>) =>
  set({ ...current, turns: current.turns.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)) });

/** For a question that was tapped on another page: it waits for the answer on its way instead of getting lost. */
export function askNext(text: string) {
  if (running) queued = text;
  else void ask(text);
}

/** Asks once. While an answer is on its way, nothing else is sent. */
export async function ask(text: string, retryId?: number) {
  const question = text.trim();
  if (!question || running) return;
  const id = retryId ?? nextId++;
  const index = current.turns.findIndex((turn) => turn.id === id);
  const before = index < 0 ? current.turns : current.turns.slice(0, index);
  const previous = before.slice(-PREVIOUS).map((turn) => turn.question);
  if (index < 0) set({ ...current, turns: [...current.turns, { id, question, state: "waiting" }] });
  else change(id, { state: "waiting", error: undefined });

  const controller = new AbortController();
  const finish = (result: Partial<Turn>) => {
    if (running !== mine) return; // already stopped
    clearTimeout(timer);
    running = null;
    change(id, result);
    const next = queued;
    queued = null;
    if (next) void ask(next);
  };
  const mine = {
    stop: (state: "stopped" | "timeout") => {
      finish({ state });
      controller.abort();
    },
  };
  const timer = setTimeout(() => mine.stop("timeout"), ANSWER_LIMIT_MS);
  running = mine;
  try {
    finish({ state: "answered", reply: await api.ai.chat(question, previous, controller.signal) });
  } catch (error) {
    finish({ state: "failed", error });
  }
}

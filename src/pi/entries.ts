// Pi's session entries as the trail the core reads (§7.4). Joined by tool call id, never by arrival
// order: in parallel tool mode results arrive in completion order (P0/Q7).
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import type { TrailEntry } from "../core/trail.ts";

/** what framepi's tools leave in a result's `details` (§2.1), and what error memory adds (§7.3).
 * Flat keys: another tool's details carry no `hashes`, so nothing is read by accident. */
export type FramepiDetails = { hashes?: string[]; wrote?: string[]; origin?: string };

export function framepiOf(details: unknown): FramepiDetails {
  if (typeof details !== "object" || details === null) return {};
  const o = details as Record<string, unknown>;
  const list = (v: unknown): string[] | undefined =>
    Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : undefined;
  return { hashes: list(o.hashes), wrote: list(o.wrote), origin: typeof o.origin === "string" ? o.origin : undefined };
}

/** the text of a message's content: a string, or its text blocks joined. */
export function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (typeof b === "object" && b !== null && (b as { type?: string }).type === "text"
        ? String((b as { text?: unknown }).text ?? "")
        : ""))
      .filter((x) => x !== "")
      .join("\n");
  }
  return "";
}

/** the shape pi's messages have here, narrowed by hand: an entry can carry another extension's shape. */
type PiMessage = {
  role?: string;
  content?: unknown;
  toolCallId?: string;
  isError?: boolean;
  details?: unknown;
};

/**
 * The current branch as a trail: user and assistant messages, a `tool_call` entry for every tool call
 * an assistant message asked for (id, program of a bash call), each result joined to its call, the
 * framepi custom messages, and the last compaction's kept entry.
 */
export function trailOf(entries: readonly SessionEntry[]): TrailEntry[] {
  const out: TrailEntry[] = [];
  for (const e of entries) {
    if (e.type === "message") {
      const m = e.message as PiMessage;
      if (m.role === "user") out.push({ id: e.id, type: "user", text: textOf(m.content) });
      else if (m.role === "assistant") {
        out.push({ id: e.id, type: "assistant", text: textOf(m.content) });
        const blocks = Array.isArray(m.content) ? m.content : [];
        for (const b of blocks) {
          if (typeof b !== "object" || b === null) continue;
          const c = b as { type?: string; id?: string; name?: string; arguments?: Record<string, unknown> };
          if (c.type !== "toolCall" || !c.id) continue;
          const command = c.arguments && typeof c.arguments.command === "string" ? c.arguments.command : "";
          out.push({ id: c.id, type: "tool_call", name: c.name ?? "", command });
        }
      } else if (m.role === "toolResult") {
        const f = framepiOf(m.details);
        out.push({
          id: e.id,
          type: "tool_result",
          call: m.toolCallId ?? "",
          text: textOf(m.content),
          error: m.isError === true,
          hashes: f.hashes,
          wrote: f.wrote,
          origin: f.origin,
        });
      }
    } else if (e.type === "custom_message") {
      out.push({ id: e.id, type: "custom", custom: e.customType, text: textOf(e.content), hashes: framepiOf(e.details).hashes });
    } else if (e.type === "compaction") {
      out.push({ id: e.id, type: "compaction", kept: e.firstKeptEntryId });
    }
  }
  return out;
}

/** the id of the last entry of the branch: the cache key for a derivation (§7.4). */
export const lastId = (entries: readonly SessionEntry[]): string => (entries.at(-1) as { id?: string } | undefined)?.id ?? "";

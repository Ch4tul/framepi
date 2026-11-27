// Q10 probe for docs/PI-API-CHECK.md: does the model's template accept a message right after
// the user's message (two context-producing entries in a row) and one right after a tool result?
// It answers both by looking at the payload the provider actually receives.
//
//   pi -e ./tools/q10-probe.ts "run this bash: echo oi; exit 3 ..."

const REQ_MEM = "Q10-REQ-MEM-1";
const ERR_MEM = "Q10-ERR-MEM-1";

export default function (pi: any) {
  // request memory: a context-producing message right after the user's message
  pi.on("before_agent_start", (event: any) => {
    if (event.messageType !== "user") return;
    return { message: { customType: "framepi-q10", content: `${REQ_MEM} placed after the user message.`, display: true } };
  });

  // error memory: a message placed after a tool result, before the next LLM call
  pi.on("tool_result", (event: any) => {
    if (event.toolName !== "bash" || !event.isError) return;
    pi.sendMessage(
      { customType: "framepi-q10", content: `${ERR_MEM} placed after a tool result.`, display: true },
      { deliverAs: "steer" }
    );
  });

  // what the provider really gets, in order
  pi.on("before_provider_request", (event: any) => {
    const payload: any = event.payload ?? event;
    const msgs: any[] = payload.messages ?? payload.input ?? [];
    const seq = msgs.map((m: any) => {
      const role = m.role ?? "?";
      const c = m.content;
      if (typeof c === "string") return role;
      if (Array.isArray(c)) return `${role}[${c.map((b: any) => b.type ?? b.role).join(",")}]`;
      return role;
    });
    const roles = msgs.map((m: any) => (m.role === "tool" ? "user" : m.role === "user" || m.role === "custom" ? "user" : m.role));
    let consecutive = 0;
    for (let i = 1; i < roles.length; i++) if (roles[i] === "user" && roles[i - 1] === "user") consecutive++;
    process.stderr.write(`[q10] roles: ${seq.join(" | ")}\n[q10] user-after-user=${consecutive}\n`);
  });
}

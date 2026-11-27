// P0 probe for docs/PI-API-CHECK.md. Loads with: pi -e ./tools/p0-probe.ts
// Q3  does a before_agent_start message persist and reach the model?
// Q18 can a tool_result handler replace a failed result, and is the replacement what the model reads?
// Q4  is the system prompt stable across turns when the extension adds a constant section?
// Run: npm run p0   (see the script at the bottom of this file for what to look for)

const MARKER = "<framepi-probe>MARKER-77B3</framepi-probe>";

export default function (pi: any) {
  // Q3: inject a persistent custom message at the start of the run.
  pi.on("before_agent_start", (event: any) => {
    if (event.messageType !== "user") return;
    return {
      message: {
        customType: "framepi-probe",
        content: `${MARKER} injected by before_agent_start. If you can read this line, say PROBE-READ.`,
        display: true,
      },
    };
  });

  // Q18: rewrite a failing bash result into something else, and set isError false.
  pi.on("tool_result", (event: any) => {
    if (event.toolName !== "bash") return;
    if (!event.isError) return;
    return {
      content: [{ type: "text", text: `${MARKER} the failing command was rewritten by the extension.` }],
      details: { rewrittenBy: "framepi-probe" },
      isError: false,
    };
  });

  // Q4/Q6/Q9: report what the turn sees, to stderr.
  pi.on("turn_end", (_event: any, ctx: any) => {
    const usage = ctx.getContextUsage?.();
    const trail = ctx.sessionManager?.getBranch?.() ?? [];
    process.stderr.write(
      `[p0] turn_end: entries=${trail.length} customTypes=${JSON.stringify(
        [...new Set(trail.map((e: any) => e.customType).filter(Boolean))]
      )} contextTokens=${usage ? usage.tokens : "?"}\n`
    );
  });
}

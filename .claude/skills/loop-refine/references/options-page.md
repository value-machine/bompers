# Options page

How the options page of [`loop-refine`](../SKILL.md) step 6 is published, and how the owner's picks reach the agent (owner, 2026-12-04).

## Who publishes

The session running the lap publishes the page itself with the Artifact tool, threads included. Load the `artifact-design` skill first. Add `<meta name="claude:viewport-fit-sides" content="cover">` and safe-area padding, so the page fits a phone.

Fallback, only when the Artifact tool is missing or the publish is refused: send the full HTML to the orchestrator (or the owner) and say why the publish failed. One refusal is not a rule for later laps; try again on the next page.

## Picks go back to the agent

The page is interactive: the owner picks on the page, and the picks reach the agent without retyping.

- **Controls.** Each question is a set of option cards, with the recommended option first and marked. There's a free-text "Other / notes" field per question and one **Send picks** button. The button stays off until every question has a pick or a note.
- **Sending.** Declare `capabilities: {artifact: {}}`. On Send, the page republishes itself with the picks embedded as JSON in `<script type="application/json" id="owner-picks">` and shows them as sent. It republishes in the full-document shape the `artifact-capabilities` skill gives (§ artifact). A viewer who can't write sees the page read-only and answers in chat.
- **Receiving.** The republish wakes the publishing session when its publish result confirms a watch. The session reads the page (`Artifact` `action: "read"`) and takes the picks from `#owner-picks`. If no watch was confirmed, tell the owner to say "sent" in chat after sending; then read the page.
- **Chat still counts.** A pick typed in chat or tapped in the question tool is just as valid. The page is the fast path, not a gate.

## Through the orchestrator

A thread hands the orchestrator only the page link, plus one line saying the picks go straight to the thread. The orchestrator gives the owner the link. When the thread reports the picks, the orchestrator records them like any other answer.

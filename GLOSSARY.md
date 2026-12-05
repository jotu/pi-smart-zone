# Pi Smart Zone

Heuristic labels for a Pi session's active context usage, based on reasoning drift or estimated context capacity.

## Language

**Smart zone**:
A heuristic label for context usage below 125,000 tokens when the context window is at least 200,000 tokens.
_Avoid_: safe zone, green zone

**Focus drift**:
A heuristic label for context usage from 125,000 through 150,000 tokens, inclusive, when the context window is at least 200,000 tokens.
_Avoid_: warning zone

**Refocus**:
A heuristic label suggesting compaction or a new session above 150,000 tokens when the context window is at least 200,000 tokens.
_Avoid_: overflow, context limit

**Context usage pending**:
The state in which Pi has no valid current estimate of active context size, such as right after compaction.
_Avoid_: unknown, zero tokens

**Context capacity**:
An estimate of the fraction of a smaller context window used by the active session. At 50% or above, the widget suggests refocusing.
_Avoid_: reasoning quality, compaction threshold

**Context limit unknown**:
The state in which the active token estimate is valid but Pi has no valid context-window estimate.
_Avoid_: context usage pending

The thresholds are heuristics, not guarantees about model quality or context limits.

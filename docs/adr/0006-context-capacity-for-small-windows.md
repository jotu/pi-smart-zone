---
status: accepted
---

# Show context capacity for small windows

The fixed reasoning-drift thresholds in [ADR 0001](0001-fixed-absolute-token-thresholds.md) can label a nearly full small context window as smart. To match the original Chezmoi extension, windows below 200,000 tokens show estimated capacity and suggest refocusing at 50%; larger windows retain the fixed thresholds. These are heuristics, not measurements of reasoning quality or Pi's automatic compaction threshold, and the cutoff creates an intentional discontinuity at 200,000 tokens.

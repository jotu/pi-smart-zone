---
status: accepted
---

# Show advice only; never compact or reset the session

The widget suggests `/compact` or `/new` for **Refocus** and for smaller context windows at or above 50% capacity, but the extension never runs either. Compacting and starting a new session discard information the user may still need, so that decision stays with the user. Pi's automatic compaction is separate; the extension's reasoning-drift and capacity warnings are heuristics, not compaction thresholds.

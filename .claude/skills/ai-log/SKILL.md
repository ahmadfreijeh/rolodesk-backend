---
name: ai-log
description: Update AI_LOG.md, a short, honest, dated summary of how this project is being built with AI. Merges the latest session into the existing sections (work split, prompts, decisions, turned-down suggestions, mistakes, time spent) instead of adding a new entry.
disable-model-invocation: true
---

# AI log update

Merge the work done in this session into `AI_LOG.md` in the project root. The file is one summary, not a list of entries: update its sections, don't add a new entry at the end.

## Rules

- **Be honest.** Write down what actually happened, including mistakes, wrong guesses and things that needed redoing. Don't make the AI or the user look better than they were.
- **Don't invent anything.** If the conversation doesn't show something clearly, ask the user. Never guess a reason, a decision or a time.
- **Keep it short and easy to read.** Plain words, one or two lines per bullet. Add only what a reader of the whole project would care about. Leave out branch names, commit steps and small follow-ups.
- **Keep it current.** If something in the log was changed or removed since, update that line. Don't leave it reading as if it still holds.
- **Never drop a mistake or a weak point to make the log look better.** Remove a weak point only when it's fixed.
- **Dates only in the overview and the timeline table.** No dates in any other section.

## Steps

1. **Read `AI_LOG.md`.** Use `git log` on the file to see when it was last updated, so you only cover work since then. If the file doesn't exist, create it with the sections below.

2. **Work out what changed** in each section:
   - **Intro, time spent and where it stands:** the days worked (listed, never a "from–to" range), total hours, and task counts from `docs/tasks/README.md`.
   - **Timeline:** one line per part of a day, with its hours. Leave out time spent on the AI log itself.
   - **How we split the work:** only if the way of working changed.
   - **Real prompts for key tasks:** at most five, copied word for word, with "[...]" for cuts. Swap one out only if a new prompt matters more.
   - **Main decisions:** choices the user made.
   - **AI suggestions I turned down:** with the user's reason.
   - **Where the AI went wrong:** what happened, and whether the user or the AI's own checks caught it. Include the user's own changes that cost time.
   - **Where I took over by hand.**
   - **The messy data:** how it was made realistic, how it was checked, and what is still weak.
   - **Before production:** must have, might have or later, and moving the team. When the user skips something for now, add it under might have or later, one short point.
   - **Looking back:** what I would cut, what I would do next time, and why not now.
   - **Session transcripts:** only links the user gives.

3. **Ask the user**, using AskUserQuestion, in one round if you can:
   - **Always:** how long they spent since the last update. Add it to the total.
   - **Every point you're unsure about,** for example a suggestion that might just have been skipped, a missing reason, or work you can't see from this session.

   If the user doesn't know or skips a question, write "not recorded".

4. **Edit the sections in place,** written in the user's voice ("I" is the user). Never edit the file before the user has answered.

5. **Tell the user** what changed, in one or two lines. Don't repeat the log.

---
name: ai-log
description: Add a dated entry to AI_LOG.md, an honest diary of how this project is being built with AI. Covers how the work was split, the main prompts, what the user decided, and which AI suggestions they turned down and why.
disable-model-invocation: true
---

# AI log entry

Add one entry to `AI_LOG.md` in the project root, based on the work done in this session since the last entry.

## Rules

- **Be honest.** Write down what actually happened, including mistakes, wrong guesses and things that needed redoing. Don't make the AI or the user look better than they were.
- **Don't invent anything.** If the conversation doesn't show something clearly, ask the user. Never guess a reason, a decision or a time.
- **Keep it short.** A few bullets per section, in plain words.

## Steps

1. **Read `AI_LOG.md`.** If it doesn't exist, create it with the heading `# AI Log` and one line saying what it is. Note the date of the last entry so you only cover work since then.

2. **Draft the entry** from this session:
   - **How we split the work:** what the user did and what the AI did.
   - **Main prompts:** the user's key requests, quoted or closely summarised. Leave out small follow-ups.
   - **What I decided:** choices the user made, including answers to questions the AI asked.
   - **Suggestions I turned down:** AI suggestions the user rejected or changed, and the user's reason.

3. **Ask the user**, using AskUserQuestion, in one round if you can:
   - **Always:** how long they spent on this work.
   - **Every point you're unsure about,** for example:
     - a suggestion that looks turned down but might just have been skipped
     - a turned-down suggestion with no reason given
     - a decision where it's unclear whether the user or the AI made it
     - work from before this session that isn't visible to you
   
   Don't fill gaps yourself. If the user doesn't know or skips a question, write "not recorded".

4. **Append the entry** to the end of `AI_LOG.md` in this format, using today's date:

   ```markdown
   ## YYYY-MM-DD: <short title>

   **Time spent:** <the user's answer>

   **How we split the work**
   - ...

   **Main prompts**
   - "..."

   **What I decided**
   - ...

   **Suggestions I turned down**
   - <suggestion>: <reason>
   ```

   Write "None" under a section that has nothing in it. Never append the entry before the user has answered.

5. **Tell the user** the entry was added, in one or two lines. Don't repeat the whole entry.

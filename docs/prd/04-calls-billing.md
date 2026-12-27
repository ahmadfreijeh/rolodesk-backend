# PRD 04: Calls and Billing

## Goal

Book a call between a selected expert and the client, record how long it really took, and work out what the expert is paid and what the client is charged. Keep each project within its call budget unless the owning PM agrees to go over.

## Who does what

- Only RAs schedule calls and mark them complete. (See PRD 01.)
- Only the owning PM can override the call budget.
- Only the owning PM marks an expert as paid and a client as charged.
- RAs and PMs can view calls and their amounts.

## Calls

- An expert can have one call per project in version 1.
- A call can be booked only for an expert who is Selected, on an Open project.
- To book, the RA enters the date, the start time and the planned length. The start must be in the future, and the planned length is 1 to 480 minutes.
- Booking moves the expert to Scheduled. Marking the call complete moves them to Completed. (See PRD 02.)
- To complete a call, the RA enters the actual length, 1 to 480 minutes.
- A closed project allows no booking and no completing. The owning PM reopens it first.
- A completed call is final and can't be changed.
- Calls can't be cancelled in version 1. If the expert is moved to Rejected or Withdrawn while a call is booked, the call becomes **Void**. A void call has no fee and no credits, and it stops counting against the budget.

**Call statuses:** Pending override, Scheduled, Completed, Void. (Pending override comes with the override, which isn't built yet.)

## Billable time

The same rule is used for the expert fee and for client credits:

- Round the length up to the next 15 minutes.
- The minimum is 30 minutes.

| Actual length | Billable time |
|---|---|
| 10 min | 30 min |
| 30 min | 30 min |
| 37 min | 45 min |
| 61 min | 75 min |

## Expert fee

- Fee = the expert's hourly rate × billable hours.
- The fee is paid in the expert's own currency, and is rounded to that currency's decimals: none for JPY, 2 for EUR, 3 for KWD.
- The expert's rate and currency are locked on the call when it is booked. Changing the rate after booking doesn't change that call.
- At booking, the fee and credits are worked out from the planned length. When the call is marked complete, they are worked out again from the actual length, which can be longer or shorter than planned.

Example: a rate of 300 EUR per hour and 45 billable minutes give a fee of 225 EUR.

## Client credits

- The client pays 1 credit per billable hour.
- Example: 45 billable minutes cost 0.75 credits.

## Call budget

- Each project has a call budget in credits. (See PRD 03.)
- When booking, the planned length is rounded the same way and turned into credits.
- The app adds up:
  - credits from completed calls (using their actual length), plus
  - credits from calls that are booked but not done yet (using their planned length), plus
  - credits for the new call.
- If the total is more than the budget, the booking is blocked. (Until the override is built, this is a plain block.)

**Override** (not built yet; comes in a later phase)
- If a booking goes over budget, the call is saved as **Pending override** and the expert stays Selected.
- The owning PM approves it with a reason, and the call becomes Scheduled (the expert moves to Scheduled), or rejects it, and the call becomes Void.
- Who decided, why and when are saved on the call.

**Calls that run long**
- If a completed call takes the project over budget, the client is still charged for the real time.
- The project is shown as **over budget**.

## Payments

Each completed call has two markers:

- **Expert paid:** yes or no.
- **Client charged:** yes or no.

The owning PM sets them. The app only records these markers. It doesn't send any money.

Not built yet: the markers come in a later phase. For now the call shows its fee and credits only.

## Time zones

- Each user picks their time zone in their profile.
- Every call time is shown in the local time of the user looking at it.
- Experts and client contacts can have a time zone too. The expert's is saved on the project when they are added, so a later change to their profile doesn't change it there.

## Not in version 1

- Follow-up calls.
- Cancelling or rescheduling a call.
- Correcting a completed call.
- Sending money or invoices.

## Open questions

1. **Expert and client time.** Experts and client contacts don't sign in. Should the call also show the time in the expert's and the contact's own time zones? Their time zones are now stored and returned by the API; how to show them is still open.
2. **Undo paid.** Can the owning PM undo "paid" or "charged" if it was set by mistake?
3. **Closing with booked calls.** Settled: a closed project is read-only, so a booked call can't be completed until the owning PM reopens the project.

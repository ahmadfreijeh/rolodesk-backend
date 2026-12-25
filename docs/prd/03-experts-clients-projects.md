# PRD 03: Experts, Clients and Projects

## Goal

Keep the basic records the rest of the CRM depends on: experts, client accounts and contacts, and projects.

Who can do what follows PRD 01. Records are never removed for good. Deleting one hides it from the app but keeps it, along with its history, calls and fees (see T007). Projects are usually closed instead.

## Companies and sectors

- Companies and sectors come from a list loaded from the old CRM.
- Users pick from that list.
- RAs and PMs can add a company that isn't on the list. Each company can have other names, such as "Acme" for Acme Motors, so the import can match it.
- Nobody can edit or remove companies, or add, edit or remove sectors, in version 1.
- Importing from the old CRM gets its own PRD later.

## Experts

**Who:** RAs and PMs create and edit experts. COs handle compliance. RAs, PMs and COs can view experts.

**Profile**
- Name, email, phone, country, short bio.
- Hourly rate and currency. The currency can be any standard currency.
- Sectors: one or more, picked from the list.

**Employment history**
- A list of roles. Each role has a company (picked from the list) and a job title.
- Each role is marked as current or past.
- The current roles are used for the restricted company check in PRD 02.

**Compliance**
- Only a CO records:
  - the date the expert signed the terms
  - the conflict check result (passed or not passed)
- Compliance is **complete** when the terms were signed within the last 12 months and the conflict check passed. Otherwise it is **not complete**.
- Everyone who can see the expert can see the compliance status.

**Search**
- Search experts by name, by current or past employer, and by sector.

## Clients

**Who:** PMs create and edit client accounts and contacts. RAs, PMs and COs can view them.

- **Account:** the client firm, such as a consulting firm, an investment fund or a corporate.
- **Contacts:** the people at that account. Contacts don't sign in.

## Projects

**Who:** a PM creates the project and becomes its owner. Only the owning PM can edit it. RAs, PMs and COs can view all projects.

**Details**
- Client account and one main contact from that account.
- Brief: what the client is asking for, such as "10 calls with former procurement heads at European car makers".
- Restricted companies, picked from the list.
- Call budget in credits. It can include parts of a credit, such as 2.5.
- Every change to the budget is logged with who made it, when, the old value and the new value.
- Status: Open or Closed.

**Owner**
- The owning PM can hand the project over to another PM.

**Closed projects**
- A closed project is read-only: no pipeline moves and no new calls.
- The owning PM can reopen it.

## Not in version 1

- Editing or removing companies, and managing sectors.
- Removing any record for good.
- Importing from the old CRM (it gets its own PRD).

## Open questions

1. **Before the import.** Users can only pick companies and sectors from the loaded list. How does that list get filled for the first version, before the import PRD is built?
2. **Client details.** What should a client account and a contact hold? I suggest: account name and type (consulting, fund or corporate), and for a contact their name, email and phone. Please confirm.
3. **Employment dates.** Should each role also have start and end dates, or is marking it current or past enough?
4. **Search matching.** Should searching by name find partial matches? For example, should "Joh" find "John Smith"?
5. **Budget.** Settled: the budget can include parts of a credit, such as 2.5.
6. **Changing the budget.** Settled that every change is recorded. Still open: can the owning PM change the budget at any time?
7. **Deleting.** Which roles can delete experts, clients, contacts and projects?

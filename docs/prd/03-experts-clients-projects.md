# PRD 03: Experts, Clients and Projects

## Goal

Keep the basic records the rest of the CRM depends on: experts, client accounts and contacts, and projects.

Who can do what follows PRD 01. Records are never removed for good. Deleting one hides it from the app but keeps it, along with its history, calls and fees (see T007). Projects are usually closed instead.

## Companies and sectors

- Companies come from the experts' employment history in the old CRM. The import adds each one that isn't on the list yet. Sectors come from a list loaded from the old CRM. Until the import is built, both lists start empty.
- Users pick from that list.
- Nobody can add a company in the app for now: companies only come from the import. When adding is built, only RAs can do it.
- A company can have other names (such as "Acme" for Acme Motors). The import uses them to match companies, and adds a spelling once it is accepted ([PRD 06](06-legacy-import.md)).
- Nobody can edit or remove companies, or add, edit or remove sectors, in version 1.
- Importing from the old CRM is in [PRD 06](06-legacy-import.md).

## Experts

**Who:** RAs create and edit experts. COs handle compliance. RAs, PMs and COs can view experts.

**For now:** experts and their roles can't be added, edited or removed in the app, because the UI doesn't have it yet. They only come from the import. The rules below on who can change them apply when it is built.

**Profile**
- Name, email, phone, country, time zone (if known), short bio.
- Hourly rate and currency. The currency can be any standard currency.
- Sectors: one or more, picked from the list. Sectors can be removed from an expert, but at least one must remain.

**Employment history**
- A list of roles. Each role has a company (picked from the list), a job title, a start date and an end date.
- A role with no end date is current. A role with an end date is past.
- Only RAs can add, edit and remove roles.
- The current roles are used for the restricted company check in PRD 02.

**Compliance**
- Only a CO records:
  - the date the expert signed the terms
  - the conflict check result (passed or not passed)
- Compliance is **complete** when the terms were signed within the last 12 months and the conflict check passed. Otherwise it is **not complete**.
- The terms date can't be in the future.
- Compliance stops being complete on the anniversary of the terms date (UTC). Terms signed on 2026-01-15 are complete through 2027-01-14.
- Everyone who can see the expert can see the compliance status.

**Search**
- Search experts by name, by current or past employer, and by sector.
- Name and company searches find partial matches in any case: "joh" finds "John Smith".

## Clients

**Who:** PMs create and edit client accounts and contacts. RAs and PMs can view them.

- **Account:** the client firm: a name and a type (consulting, fund or corporate).
- **Contacts:** the people at that account: name, email, phone and time zone (if known). Contacts don't sign in.

## Projects

**Who:** a PM creates the project and becomes its owner. Only the owning PM can edit it. RAs and PMs can view all projects.

**Details**
- Client account and one main contact from that account.
- Brief: what the client is asking for, such as "10 calls with former procurement heads at European car makers".
- Restricted companies, picked from the list. The owning PM can change them while the project is Open. Experts already on the pipeline stay where they are, and the check runs again when they are proposed (PRD 02).
- Call budget in credits. It can include parts of a credit, such as 2.5.
- The owning PM can change the budget only while the project is Open.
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
- Importing from the old CRM (see [PRD 06](06-legacy-import.md)).

## Open questions

1. **Before the import.** Settled: nothing is loaded. The seeder only adds roles and users, and companies and sectors come with the import.
2. **Client details.** Settled: an account has a name and a type (consulting, fund or corporate). A contact has a name, email and phone.
3. **Employment dates.** Settled: each role has a start date and an end date. No end date means current.
4. **Search matching.** Settled: partial matches in any case, so "Joh" finds "John Smith".
5. **Budget.** Settled: the budget can include parts of a credit, such as 2.5.
6. **Changing the budget.** Settled: every change is recorded, and the owning PM can change it only while the project is Open.
7. **Deleting.** Which roles can delete experts, clients, contacts and projects? For now nobody can: there are no delete actions for these records until this is decided.

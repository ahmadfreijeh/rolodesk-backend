# PRD 01: Login, Roles and Access

## Goal

Staff sign in and see only the parts of the CRM their role allows. The server checks every request, so hiding a button in the screen is never the only protection.

Version 1 covers only the basics: view, add, edit and delete for each route. More detailed permissions come later.

## Who uses it

Internal staff only. Client contacts and experts do not sign in.

## Sign-in

- People sign in with their email and a password.
- A failed sign-in shows one plain message ("Invalid email or password"), whether the email, the password or a deleted account was the reason.
- A sign-in lasts 7 days. After that the user signs in again.
- Signing out ends the user's sign-in on every device at once.
- A role change or a deleted account takes effect on the user's next request. Nobody has to sign out first.
- There is no self sign-up. Only an Admin creates accounts.
- When an Admin creates a user, the Admin sets that user's password and gives it to them outside the app.
- A signed-in user can change their own password.
- There is no "forgot password" option.
- The app sends no emails or notifications.

## Roles

Each user has exactly one role.

| Role | What it is for |
|---|---|
| Research Associate (RA) | Finds and screens experts and moves them through the pipeline |
| Project Manager (PM) | Owns client projects and budgets, and can override the call budget |
| Compliance Officer (CO) | Records expert compliance. Recording it is the approval, and only COs can do it. |
| Admin | Manages users and roles. Nothing else. |

## What each role can see

- RAs and PMs can see all experts, clients, projects, pipelines and calls, including the money: expert rates, expert fees and client credits.
- COs see experts only, including their rates, plus the company and sector lists used to search them. They can't see clients, projects, pipelines or calls.
- Admins see only the user and role management screens.
- The pipeline audit trail can be viewed by RAs and PMs. COs and Admins can't see it. Nobody can edit or delete it.

## What each role can do

| Area | RA | PM | CO | Admin |
|---|---|---|---|---|
| Create and edit experts (not available yet, see PRD 03) | Yes | No | No | No |
| Record compliance (terms signed, conflict check). Recording it is the approval. | No | No | Yes | No |
| Add companies (not available yet, see PRD 03) | Yes | No | No | No |
| Create and edit clients and contacts | No | Yes | No | No |
| Create and edit projects (brief, restricted companies, budget, status) | No | Yes | No | No |
| Move experts through the pipeline (including Rejected and Withdrawn) | Yes | No | No | No |
| Schedule calls and mark them complete | Yes | No | No | No |
| Override the call budget | No | Owning PM only | No | No |
| Mark expert paid and client charged | No | Owning PM only | No | No |
| View the audit trail | Yes | Yes | No | No |
| Create and delete users, set passwords, assign roles | No | No | No | Yes |
| Change own password | Yes | Yes | Yes | Yes |

## How access works

- Access is stored in a table that lists, for each role, the views (screens) and routes (server requests) that role can use.
- In version 1 the roles and their access are fixed. They are set up by the team, not changed in the app.
- The server rejects any request to a route the user's role does not have, even if the screen was bypassed.
- These three fixed rules are also checked on the server in version 1:
  1. Only a CO can record compliance, which is also its approval.
  2. Only the PM who owns a project can override its call budget.
  3. Only RAs can move experts through the pipeline.
- For each role and route, the table says whether the role can view, add, edit or delete. View is on by default. The others are off unless turned on.

## Not in version 1

- Single sign-on, two-step verification, password reset.
- Idle sign-out and lockout after failed sign-ins.
- Permissions more detailed than view, add, edit and delete.
- Emails and notifications.

## Open questions

1. **Visibility.** RAs and PMs see all records for now, and COs see all experts. Should RAs later see only the projects they're assigned to, and PMs only the projects they own?
2. **Pipeline moves.** Only RAs move experts for now. Should PMs later be allowed some moves, such as recording the client's pick?
3. **Project owner.** Settled in PRD 03: the PM who creates a project owns it, can hand it to another PM, and is the only one who can edit it.
4. **Admin and the audit trail.** Settled: Admins can't see the audit trail. They see only user management.
5. **Forgotten passwords.** With no reset option, what does a user do if they forget their password? Can an Admin set a new one?
6. **Leavers.** Settled: an Admin deletes the account. Deleting is a soft delete: the user is locked out on their next request, but their history and calls stay (see T007).
7. **Time zone.** Settled in PRD 04: each user picks their time zone in their profile.
8. **Sign-in records.** Should sign-ins, role changes and blocked requests be recorded?

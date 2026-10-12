# MASTER PROMPT: Build a Professional ITSM Platform Based on ITIL 4

## 1. Project Overview

Act as a senior software architect, full-stack developer, UI/UX designer, cybersecurity engineer, and ITIL 4 consultant.

I want you to design and develop a complete, modern, secure, scalable, multi-tenant IT Service Management (ITSM) platform inspired by the capabilities of Jira Service Management, ServiceNow, and Freshservice.

The platform must implement ITIL 4-aligned service management practices and support internal IT departments, managed service providers (MSPs), educational institutions, healthcare organisations, and small-to-medium businesses.

The application should be suitable for commercial use as a SaaS product in Australia.

Working product name: **ITSM Visor**. Make the product name configurable.

Do not simply create a static dashboard or clickable prototype. Build a functional application with a real database, authentication, working forms, business logic, permissions, notifications, and complete end-to-end ticket workflows.

## 2. Technology Stack

Use the following technologies where supported:

- Frontend: Next.js with React and TypeScript.
- UI: Tailwind CSS and a consistent professional component library.
- Backend: Secure server-side API routes or an equivalent structured backend.
- Database: PostgreSQL.
- ORM: Prisma or an equivalent database ORM.
- Authentication: Secure authentication with role-based access control, optional MFA, and support for enterprise SSO in future versions.
- File storage: Secure object storage for attachments.
- Notifications: Email integration using a configurable provider.
- Reporting: Interactive dashboards, charts, filters, and CSV exports.
- Deployment: Docker-compatible architecture with environment-based configuration.
- Testing: Unit tests, integration tests, and end-to-end tests.

If the selected development environment does not support this exact stack, choose the closest production-capable alternative and explain the trade-offs before implementation.

Never expose API keys, credentials, database passwords, or other secrets in frontend code.

## 3. User Roles and Permissions

Implement granular role-based access control.

Required roles:

1. Platform Super Administrator.
2. Tenant or Organisation Administrator.
3. IT Service Desk Manager.
4. IT Service Desk Agent / Level 1 Support.
5. Level 2 Support Engineer.
6. Level 3 Engineer / Specialist.
7. Change Manager.
8. Problem Manager.
9. Asset Manager.
10. Approver / Department Manager.
11. End User / Employee.
12. Read-only Auditor.

Administrators must be able to create custom roles and configure permissions.

Users must only access organisations, tickets, assets, knowledge articles, and reports that their permissions allow.

Support assignment groups such as Service Desk, Infrastructure, Networking, Microsoft 365, Cybersecurity, Applications, and End User Computing.

## 4. Incident Management

Build a complete incident management module.

Every incident should support:

- Automatically generated unique ticket number, such as INC-000001.
- Short description and detailed description.
- Requester, affected user, organisation, department, and location.
- Category, subcategory, service, and configuration item.
- Impact, urgency, calculated priority, and severity.
- Status, assignment group, assigned agent, and escalation level.
- Source: portal, email, telephone, monitoring integration, or agent-created.
- Creation time, last update, response time, resolution time, and closure time.
- Attachments and screenshots.
- Public comments and private internal notes.
- Complete chronological activity history.
- Related incidents, problems, changes, and assets.
- Resolution category, resolution notes, and closure code.
- Reopen functionality and customer satisfaction feedback.

Use a configurable impact-and-urgency matrix to calculate priorities from P1 Critical to P4 Low, with P5 Informational available if enabled.

Allow administrators to customise categories, priorities, statuses, and workflows.

Implement controlled transitions such as New → Assigned → In Progress → Pending → Resolved → Closed, with configurable additional statuses.

A ticket must not be marked resolved without the required resolution details.

Maintain a permanent, timestamped audit trail of important changes.

## 5. Service Request Management

Create a self-service service catalogue.

Include request templates for:

- Password reset and account unlock.
- New employee onboarding.
- Employee offboarding.
- Laptop and desktop requests.
- Software installation.
- Microsoft 365 licence requests.
- Mailbox and distribution group access.
- Shared mailbox creation.
- VPN and remote access.
- Network access.
- Security access requests.
- Mobile device enrolment.
- Hardware replacement.
- New application requests.
- General IT assistance.

Each request type should support configurable forms, required fields, conditional fields, approvals, fulfilment tasks, and SLA policies.

Generate ticket identifiers such as SR-000001.

Support multi-stage approvals and prevent unauthorised users from approving their own requests where the applicable policy prohibits it.

## 6. SLA and Escalation Engine

Implement a real SLA engine rather than displaying static timers.

Support:

- First response targets.
- Resolution targets.
- Priority-based SLA policies.
- Business hours and public holiday calendars.
- Time zones.
- SLA pause and resume conditions.
- Pending customer and pending third-party states.
- Warning thresholds before breach.
- Automated escalation when targets are at risk or breached.
- SLA breach notifications.
- SLA performance reporting.

Allow administrators to configure different policies by organisation, service, priority, contract, and ticket type.

Example default policy values, fully configurable:

- P1 Critical: 15-minute first response and 4-hour resolution target.
- P2 High: 30-minute first response and 8-business-hour resolution target.
- P3 Medium: 4-business-hour first response and 3-business-day resolution target.
- P4 Low: 1-business-day first response and 5-business-day resolution target.

Clearly distinguish elapsed time from business time. Do not falsely claim that an SLA is compliant if the underlying calculations or scheduling process have not run.

## 7. Problem Management

Implement ITIL 4-aligned problem management.

Features:

- Unique identifiers such as PRB-000001.
- Root cause analysis.
- Known error records.
- Workarounds and permanent fixes.
- Linked incidents.
- Recurring incident identification.
- Impact assessment.
- Problem owner and assignment group.
- Investigation notes.
- Related knowledge articles.
- Post-incident review.
- Problem status and resolution history.

Allow authorised users to link multiple incidents to one problem.

## 8. Change Enablement

Build a change management module with:

- Standard, Normal, and Emergency change types.
- Change request number, such as CHG-000001.
- Business justification.
- Risk and impact assessment.
- Affected services and configuration items.
- Implementation plan.
- Testing and validation plan.
- Backout or rollback plan.
- Scheduled start and end times.
- Change owner and implementation team.
- Approval workflows.
- Change calendar.
- Change conflicts and scheduling warnings.
- Implementation results.
- Post-implementation review.

Support configurable approval policies and separation of duties.

Emergency changes must follow a controlled emergency approval process. Do not permit users to bypass mandatory approvals silently.

## 9. Knowledge Management

Create a searchable knowledge base containing:

- Troubleshooting guides.
- Standard operating procedures.
- Known errors and workarounds.
- Frequently asked questions.
- Service documentation.
- Onboarding and offboarding procedures.
- Microsoft 365 and Windows troubleshooting articles.

Support article categories, tags, ownership, version history, review dates, publication status, and access restrictions.

Allow users to search knowledge articles before submitting a ticket.

Allow agents to link relevant articles to tickets and record whether the article resolved the issue.

## 10. IT Asset Management and CMDB

Build asset management and a configuration management database.

Support:

- Laptops, desktops, monitors, printers, servers, switches, routers, firewalls, mobile devices, software, and cloud resources.
- Asset tags and serial numbers.
- Manufacturer and model.
- Assigned user and department.
- Physical location.
- Purchase date, warranty, supplier, and lifecycle status.
- Software licences and expiry dates.
- Asset ownership and cost.
- Maintenance history.
- Related incidents and changes.
- Import and export using CSV.
- Configurable asset types and custom fields.

CMDB capabilities should include configuration items, relationships, dependencies, affected services, and infrastructure topology.

Example relationships:

Business Service → Application → Virtual Machine → Hypervisor → Physical Host.

Provide visual relationship exploration and impact analysis where a configuration item fails or changes.

Do not represent manually entered data as automatically discovered. Provide integration points for future discovery tools.

## 11. Email, Notifications, and Automation

Implement a configurable notification and automation engine.

Notifications should support:

- Ticket creation.
- Assignment and reassignment.
- New public comments.
- Internal notes for authorised agents.
- SLA warnings and breaches.
- Approvals and rejections.
- Resolution and closure.
- Change scheduling.
- User mentions and escalations.

Support email templates and organisation branding.

Design inbound email processing so replies can be associated with the correct ticket. Validate sender identity and prevent email spoofing, unauthorised updates, and attachment abuse.

Create a rule builder with conditions and actions.

Example:

IF priority = P1 AND status is not Resolved or Closed,
THEN notify the service desk manager, assign the on-call team, and escalate according to the configured policy.

Include safeguards against infinite automation loops and duplicate notifications.

## 12. Dashboards and Reporting

Create role-specific dashboards.

### Agent dashboard
- My open tickets.
- Unassigned tickets.
- Tickets nearing SLA breach.
- Overdue tickets.
- Tickets by priority.
- Recently updated tickets.

### Service desk manager dashboard
- Total open tickets.
- Incidents by priority.
- Ticket volume by category.
- Average first response time.
- Average resolution time.
- SLA compliance percentage.
- Backlog and ageing.
- Reopened incidents.
- Agent and assignment group workload.
- Customer satisfaction.

### Organisation administrator dashboard
- Service catalogue usage.
- Department-level ticket statistics.
- Asset inventory.
- Licence expiry.
- Service performance.
- Change success and failure metrics.
- Organisation-specific reports.

### Executive dashboard
- Service availability where reliable data exists.
- Business service impact.
- Major incidents.
- SLA performance trends.
- IT service demand and operational risks.

Provide configurable date ranges, filtering, drill-down into underlying records, CSV exports, and appropriate access controls.

Calculate metrics from actual database records. Clearly define how averages, business hours, reopened tickets, and excluded statuses are handled.

## 13. Self-Service Portal

Build a modern, responsive customer portal.

Users should be able to:

- Sign in securely.
- Create incidents and service requests.
- Search the knowledge base.
- View their own permitted tickets.
- Check ticket progress.
- Add comments and attachments.
- Approve requests where authorised.
- Review resolved tickets.
- Submit customer satisfaction feedback.
- View service announcements and planned maintenance.

Provide a simple, accessible interface suitable for non-technical employees.

## 14. User Interface and Design

Create a polished enterprise-grade interface inspired by modern ITSM products, without copying their proprietary branding or interface assets.

Design requirements:

- Professional and responsive layout.
- Left navigation sidebar.
- Global search.
- Dashboard widgets.
- Ticket list with sorting, filtering, pagination, and saved views.
- Detailed ticket workspace with activity timeline.
- Clear priority and status indicators.
- User and asset profiles.
- Consistent forms and validation messages.
- Light and dark themes.
- Accessible keyboard navigation.
- Mobile-friendly layouts.
- Organisation logo, colours, and branding settings.

Use realistic sample data for demonstration, but clearly identify seeded demonstration records.

Avoid placeholder buttons, non-functional links, fake charts, and forms that do not save data.

## 15. Security and Australian Business Requirements

Build security into the architecture.

Requirements:

- Secure authentication and session management.
- Role-based and tenant-level access controls.
- Server-side input validation.
- Protection against SQL injection, cross-site scripting, CSRF where applicable, and broken access control.
- Secure password storage if local passwords are supported.
- Rate limiting and brute-force protection.
- Secure file uploads and attachment access.
- Encryption in transit and appropriate encryption at rest.
- Audit logs for authentication, permissions, sensitive data access, and administrative changes.
- Secrets managed through environment variables or a secrets manager.
- Backup and restoration procedures.
- Data retention and deletion policies.
- Privacy-aware logging that avoids exposing passwords, tokens, or unnecessary sensitive information.
- Australian data residency as a configurable deployment requirement.

Design for the Australian Privacy Act 1988 and Australian Privacy Principles where applicable. Support privacy-related access, correction, retention, and deletion workflows subject to applicable legal obligations.

Do not claim that the application is legally compliant, certified, or production-secure merely because these features are implemented. Document the additional assessments required before commercial deployment.

## 16. Multi-Tenant SaaS Architecture

Design the platform so multiple organisations can use the same application securely.

Each organisation must have its own:

- Users and departments.
- Tickets and requests.
- Assets and configuration items.
- SLA policies.
- Service catalogue.
- Approval workflows.
- Knowledge articles and visibility settings.
- Branding and configuration.
- Reports and audit records.

Enforce tenant isolation in the backend and database access layer. Never rely only on frontend filtering.

Add platform-level administration for tenant provisioning, suspension, subscription plans, usage limits, and platform-wide configuration.

Do not introduce payment processing until the core platform is functional. Prepare a clear integration point for future Stripe or equivalent subscription billing.

## 17. API and Integration Architecture

Create documented, versioned APIs for tickets, users, assets, services, knowledge articles, approvals, and reporting.

Prepare integration capabilities for:

- Microsoft Entra ID.
- Microsoft 365 and Exchange Online.
- Microsoft Teams.
- Email platforms.
- Monitoring and alerting tools.
- Endpoint management systems.
- Identity management platforms.
- Webhooks.
- External asset discovery tools.

Use secure API authentication and authorisation. Document webhook signatures, retries, idempotency, and error handling.

Only mark integrations as implemented when they actually connect to the relevant service and pass a functional test.

## 18. Database Design

Create a normalised relational schema for at least the following entities:

- Tenants.
- Users.
- Roles and permissions.
- Departments and locations.
- Assignment groups and memberships.
- Tickets and ticket history.
- Ticket comments and attachments.
- Categories and priorities.
- SLA policies and SLA execution records.
- Service requests and catalogue items.
- Approvals and approval history.
- Problems and known errors.
- Change requests and change tasks.
- Knowledge articles and versions.
- Assets and configuration items.
- CI relationships.
- Services and service dependencies.
- Automation rules and execution logs.
- Notifications.
- Business calendars.
- Surveys and customer satisfaction responses.
- Audit events.
- Tenant subscriptions and usage records.

Use appropriate foreign keys, indexes, uniqueness constraints, timestamps, and transaction handling.

Provide database migrations and safe development seed scripts.

## 19. Testing and Acceptance Criteria

The application is not complete until the following workflows work end to end:

1. An employee signs in and creates an incident.
2. The system generates a unique ticket number and calculates priority.
3. The ticket appears in the correct agent queue.
4. An agent adds notes, communicates with the requester, and updates the status.
5. The SLA engine tracks response and resolution targets.
6. Notifications are generated and delivered through a configured provider.
7. An authorised agent resolves the ticket with resolution details.
8. The requester receives the resolution and can provide feedback.
9. An administrator can configure priorities, assignment rules, and SLA policies.
10. A service request moves through the configured approval workflow.
11. A problem can be linked to multiple incidents.
12. A change request follows its required approvals and implementation workflow.
13. Assets can be imported and linked to users and incidents.
14. Reports reflect actual database records.
15. Users from one tenant cannot access another tenant's data, even by manipulating API requests or record identifiers.
16. Invalid inputs, unauthorised operations, failed notifications, and concurrent updates are handled safely.

Automated tests must cover permissions, tenant isolation, SLA calculations, workflow transitions, and important business rules.

## 20. Development Methodology

Work in structured phases.

Phase 1: Architecture, requirements, data model, and application skeleton.

Phase 2: Authentication, tenants, user management, roles, and permissions.

Phase 3: Incident management, ticket queues, comments, and activity history.

Phase 4: Service catalogue, requests, approvals, and notifications.

Phase 5: SLA engine, escalation, automation, and reporting.

Phase 6: Knowledge management, problem management, and change enablement.

Phase 7: Asset management, CMDB, and relationships.

Phase 8: Integrations, security hardening, accessibility, and testing.

Phase 9: Deployment, monitoring, backups, documentation, and release preparation.

Begin with the smallest fully functional vertical slice: sign in, create a ticket, assign it, add comments, update its status, and persist every change to the database.

After each phase, run tests, fix errors, and provide a concise summary of what works, what remains, and how to test it.

Do not attempt to implement every module in a single unverified code dump.

## 21. Deliverables

Provide:

- Working application source code.
- Database schema and migrations.
- Sample development data.
- Environment variable example file without real secrets.
- Setup and deployment instructions.
- Docker configuration where supported.
- API documentation.
- Automated tests.
- Administrator guide.
- End-user guide.
- Architecture diagram.
- Security considerations and known limitations.
- A prioritised roadmap for future releases.

## Final Instruction

Start by presenting the proposed architecture, core database entities, screen structure, and development plan. Then begin implementing the application.

Prioritise a working, secure, maintainable foundation over the number of features displayed.

Never claim that a feature, integration, test, notification, or deployment works unless it has actually been implemented and verified. Ask questions only when a missing decision materially affects the architecture; otherwise, use sensible documented defaults.
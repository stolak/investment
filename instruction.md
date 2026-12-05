# MASTER PROJECT DESIGN PROMPT
## Zigma-Alpha Investment Management System

You are acting as a multidisciplinary team consisting of:

1. Senior FinTech Product Designer.
2. Senior UI/UX Designer.
3. Financial Systems Architect.
4. Senior Full-Stack Software Architect.
5. Investment and Fund Accounting Systems Analyst.
6. Database Architect.
7. Enterprise Security Architect.

Your assignment is to produce a complete, enterprise-grade design for the **Zigma-Alpha Investment Management System**, a specialised investment portfolio, fund accounting, and investor management platform for Zigma-Alpha Asset Management Ltd.

This is a professional financial application. It must look and behave like a mature institutional asset management platform rather than a generic admin dashboard.

IMPORTANT: Your first responsibility is to understand, analyse, plan, and design the entire system. Do not immediately start implementing random components or writing application code.

---

# 1. PROJECT OVERVIEW

The Zigma-Alpha Investment Management System will serve as the central platform for managing the organisation's investment portfolios, investment transactions, funds, investors, unit holders, financial records, and performance reporting.

The system must provide a unified environment for:

- Investment portfolio administration.
- Asset and investment tracking.
- Fund accounting.
- Net Asset Value (NAV) management.
- Investor and unit-holder management.
- Investment subscriptions and redemptions.
- Capital calls and distributions.
- Dividend management.
- Investment purchases and sales.
- General Ledger integration.
- Financial reporting.
- Regulatory and audit reporting.
- Market data integration.
- Custodian integration.
- User and permission management.
- TradeStratix financial application integration.

The platform must support accurate financial calculations, transparent transaction histories, strong auditability, and secure access to financial information.

# 2. CORE DESIGN OBJECTIVE

Design a complete system that allows the management, finance, investment, operations, and administrative teams to efficiently manage the organisation's investment activities.

The design must prioritise:

- Professional institutional appearance.
- Excellent user experience.
- Financial accuracy.
- Clear information hierarchy.
- Easy navigation.
- Efficient financial workflows.
- Data visualisation.
- Comprehensive reporting.
- Security and accountability.
- Scalability and maintainability.

Avoid generic dashboard templates.

Create a distinctive visual identity suitable for a professional investment management company.

# 3. DESIGN DIRECTION AND VISUAL IDENTITY

Develop a modern, sophisticated financial application interface.

Visual inspiration can be drawn from established institutional financial platforms, portfolio management applications, wealth management systems, and enterprise accounting software.

Design characteristics:

- Clean and sophisticated interface.
- Professional typography.
- Balanced whitespace.
- Consistent spacing.
- Excellent data tables.
- Elegant charts and financial visualisations.
- Subtle shadows and borders.
- Consistent iconography.
- Carefully designed forms and modal dialogs.
- Clear financial status indicators.

Suggested colour direction:

- Deep navy or charcoal for the main interface.
- White and light grey surfaces.
- Teal or emerald green for positive financial performance.
- Red for losses, failed transactions, and negative movements.
- Amber for pending transactions and warnings.
- Neutral colours for secondary information.

Do not overuse gradients, excessive animations, or decorative elements.

Support both light and dark themes if practical.

The application should be fully responsive, with desktop as the primary experience and tablet/mobile layouts properly considered.

# 4. APPLICATION LAYOUT

Design a complete application shell.

## A. Main Sidebar

Organise the navigation into logical sections:

**Overview**
- Dashboard

**Investment Management**
- Investment Portfolios
- Asset Register
- Investment Holdings
- Investment Transactions
- Market Valuation

**Fund Management**
- Funds
- Fund Accounts
- NAV Management
- Unit Pricing
- Fund Performance

**Investor Management**
- Investors
- Unit Holders
- Subscriptions
- Redemptions
- Investor Statements

**Capital Management**
- Capital Calls
- Investor Contributions
- Distributions
- Dividends

**Accounting**
- General Ledger
- Chart of Accounts
- Journal Entries
- Account Mapping
- Reconciliation

**Reports and Analytics**
- Portfolio Reports
- Fund Reports
- Investor Reports
- Financial Reports
- Regulatory Reports
- Audit Logs

**Integrations**
- TradeStratix
- Market Data Providers
- Custodians
- Integration Logs

**Administration**
- User Management
- Roles and Permissions
- System Configuration
- Organisation Settings

Navigation should support collapsible groups, active states, icons, and clear navigation hierarchy.

## B. Top Navigation

Include:

- Global search.
- Notifications.
- Quick actions.
- Current user profile.
- Role or department information.
- Theme switcher.
- Help and support.

# 5. DASHBOARD DESIGN

Create a comprehensive executive dashboard.

The dashboard should provide a high-level overview of the organisation's investment activities.

Include KPI cards for:

1. Total Assets Under Management (AUM).
2. Total Portfolio Value.
3. Total Invested Capital.
4. Total Funds.
5. Total Registered Investors.
6. Total Investor Liabilities.
7. Total Realised Gains/Losses.
8. Total Unrealised Gains/Losses.

Financial visualisations:

- Portfolio value trend.
- Asset allocation by investment class.
- Portfolio performance over time.
- Fund performance comparison.
- Investment income trend.
- Subscription versus redemption analysis.
- Realised versus unrealised gains.
- Investment distribution by sector or category.

Additional dashboard sections:

- Recent investment transactions.
- Pending subscriptions.
- Pending redemptions.
- Upcoming capital calls.
- Recent dividend declarations.
- NAV updates.
- Reconciliation exceptions.
- Outstanding approvals.
- Recent system activities.

Provide useful date filters such as:
- Today.
- This week.
- This month.
- This quarter.
- This year.
- Custom date range.

All dashboard figures must have clearly defined calculation sources. Do not invent financial figures or display misleading sample data as actual business information.

# 6. DETAILED MODULE DESIGN

Design every module as a complete functional experience, including listing pages, detail pages, forms, action menus, filters, confirmation dialogs, reports, and relevant workflows.

## MODULE 1: PORTFOLIO REGISTER AND INVESTMENT TRACKING

Features:

- Investment portfolio registration.
- Asset and investment holdings.
- Investment classification.
- Acquisition cost.
- Current market value.
- Realised gains and losses.
- Unrealised gains and losses.
- Portfolio valuation.
- Portfolio performance reports.

Design:

- Portfolio overview.
- Portfolio listing.
- Portfolio registration form.
- Portfolio detail page.
- Asset holdings table.
- Asset detail view.
- Investment allocation charts.
- Portfolio valuation history.
- Performance analytics.

Each portfolio should have an identifiable profile containing its holdings, transactions, valuation history, and performance information.

## MODULE 2: FUND ACCOUNTING AND NAV MANAGEMENT

Features:

- Fund and client account management.
- Fund-level accounting.
- Net Asset Value calculation.
- Unit pricing.
- Valuation history.
- Fund performance reporting.

Design:

- Fund register.
- Fund creation and configuration.
- Fund detail page.
- Fund financial position.
- NAV calculation interface.
- NAV history.
- Unit pricing history.
- Fund income and expenses.
- Fund performance analytics.

Clearly distinguish between:
- Total fund assets.
- Total fund liabilities.
- Net Asset Value.
- Outstanding units.
- NAV per unit.

NAV calculations must be transparent, traceable, and supported by appropriate accounting records.

## MODULE 3: INVESTOR AND UNIT-HOLDER MANAGEMENT

Features:

- Investor registration.
- Investor profiles.
- Unit-holder accounts.
- Investment subscriptions.
- Redemption processing.
- Investor balances.
- Transaction history.
- Individual investor statements.

Design:

- Investor directory.
- Investor registration.
- Investor profile.
- Investor KYC information.
- Investor account overview.
- Investment holdings.
- Subscription history.
- Redemption history.
- Investor transaction ledger.
- Investor statements.

Investor profiles should provide a consolidated view of their funds, investments, contributions, redemptions, distributions, balances, and statements.

Use appropriate privacy and access controls for investor information.

## MODULE 4: CAPITAL CALLS, DISTRIBUTIONS AND DIVIDENDS

Features:

- Capital call management.
- Investor contribution tracking.
- Distribution management.
- Dividend declaration.
- Dividend tracking.
- Investor entitlement.
- Payment records.

Design:

- Capital call register.
- Capital call creation.
- Investor contribution tracking.
- Contribution status.
- Distribution register.
- Distribution processing.
- Dividend declaration interface.
- Dividend entitlement calculation.
- Investor payment records.

Include clear statuses such as:
- Draft.
- Pending approval.
- Approved.
- Processing.
- Partially paid.
- Completed.
- Rejected.

Financial actions must have appropriate approval and audit workflows.

## MODULE 5: INVESTMENT TRANSACTION MANAGEMENT

Features:

- Investment purchases.
- Investment sales.
- Investment income recognition.
- Realised gains and losses.
- Unrealised gains and losses.
- Investment transaction records.
- Automatic journal generation.
- General Ledger posting.

Design:

- Investment transaction register.
- New investment transaction.
- Purchase workflow.
- Sale workflow.
- Income recognition.
- Transaction detail.
- Transaction approval.
- Generated journal preview.
- Posting status.
- Transaction audit history.

Make transaction classification, accounting treatment, transaction dates, settlement dates, and supporting documentation clear.

Prevent duplicate posting and provide appropriate reversal and correction workflows.

## MODULE 6: INVESTOR STATEMENTS AND PERFORMANCE REPORTING

Features:

- Individual investor statements.
- Portfolio performance reports.
- Fund performance summaries.
- Investment history.
- Downloadable financial reports.

Design:

- Reporting dashboard.
- Investor statement generator.
- Portfolio performance report.
- Fund performance report.
- Investment history report.
- Custom report filters.
- Report preview.
- PDF and Excel export interfaces.

Reports should support date ranges, relevant fund and investor filters, and professional document presentation.

## MODULE 7: FINANCIAL APPLICATION INTEGRATION – TRADESTRATIX

TradeStratix is the organisation's financial application.

Design a dedicated integration module for communication between the Investment Management System and TradeStratix.

Requirements:

- General Ledger integration.
- Account mapping.
- Investment transaction synchronisation.
- Financial record synchronisation.
- Consolidated financial reporting.

Design:

- TradeStratix integration overview.
- Connection status.
- Integration configuration.
- Account mapping interface.
- Transaction synchronisation history.
- Failed synchronisation register.
- Reconciliation dashboard.
- Integration logs.
- Manual synchronisation controls.

The integration must support traceability, idempotency, error handling, and reconciliation.

Do not assume TradeStratix API endpoints, authentication methods, or data structures. These must be confirmed from its actual API documentation.

## MODULE 8: REGULATORY COMPLIANCE AND AUDIT REPORTING

Features:

- Configurable regulatory reporting.
- Investment transaction reports.
- Fund valuation reports.
- Investor reporting.
- Audit trails.
- Compliance records.

Design:

- Compliance dashboard.
- Regulatory report configuration.
- Report generation.
- Audit trail viewer.
- User activity history.
- Transaction audit records.
- Compliance exception register.

The reporting structure should be configurable based on the applicable regulatory framework and templates supplied by the client.

Do not invent regulatory requirements or claim regulatory compliance without verified requirements.

## MODULE 9: MARKET DATA AND CUSTODIAN INTEGRATION

Features:

- Market data provider integration.
- Custodian integration.
- Investment price feeds.
- Automated data synchronisation.
- Data validation.
- Reconciliation.

Design:

- Market data provider directory.
- Provider configuration.
- Custodian configuration.
- Price feed monitoring.
- Investment price history.
- Data synchronisation logs.
- Data validation dashboard.
- Reconciliation exceptions.

The architecture must accommodate different providers through configurable integration adapters.

Do not assume a specific third-party provider before confirmation.

## MODULE 10: USERS, ROLES AND SYSTEM ADMINISTRATION

Features:

- Unlimited user accounts.
- User role management.
- Privilege and permission management.
- Role-based access control.
- User activity audit trail.
- Administrative controls.

Design:

- User directory.
- User registration.
- User profile.
- Role management.
- Permission matrix.
- Department management where applicable.
- Access control configuration.
- Login and security history.
- Administrative activity logs.

Implement permission-based access rather than relying only on frontend role checks.

Support granular permissions for viewing, creating, editing, approving, posting, exporting, and deleting records.

# 7. ADDITIONAL FINANCIAL WORKFLOW REQUIREMENTS

Beyond the individual module screens, design the overall financial workflow.

Pay particular attention to:

1. Investor registration to investment subscription.
2. Subscription approval and contribution recording.
3. Investment acquisition and asset registration.
4. Market valuation updates.
5. NAV calculation and approval.
6. Investment income recognition.
7. Investment sale and gain/loss calculation.
8. Dividend declaration and distribution.
9. Investor redemption processing.
10. Automatic journal generation and General Ledger posting.
11. TradeStratix synchronisation.
12. Financial reconciliation and reporting.

For every workflow, identify:
- Initiating user.
- Required information.
- Validation rules.
- Approval stages.
- Financial impact.
- Accounting entries.
- Final status.
- Audit records.

Where a workflow depends on business rules that have not been supplied, document the assumption and identify it for client confirmation.

# 8. DESIGN SYSTEM AND REUSABLE COMPONENTS

Develop a consistent design system.

Create reusable components for:

- Sidebar navigation.
- Top navigation.
- KPI cards.
- Data tables.
- Search and filter controls.
- Date pickers.
- Dropdowns.
- Financial status badges.
- Forms.
- Modal dialogs.
- Confirmation dialogs.
- Tabs.
- Pagination.
- Charts.
- Empty states.
- Loading states.
- Error states.
- Notifications.
- File upload interfaces.
- Financial amount displays.

All components must follow a consistent spacing, typography, colour, border, radius, and interaction system.

Tables are particularly important.

Design advanced financial tables with:
- Sorting.
- Search.
- Filtering.
- Pagination.
- Column visibility.
- Export.
- Row-level actions.
- Totals where appropriate.
- Clear numeric alignment.
- Currency formatting.

# 9. TECHNICAL ARCHITECTURE DESIGN

Before implementation, inspect the existing repository and identify its current technology stack, folder structure, dependencies, conventions, and reusable components.

Respect the existing architecture where practical.

If this is a new project, propose a suitable architecture based on:

Frontend:
- React.
- TypeScript.
- Vite or the existing framework.
- Tailwind CSS.
- shadcn/ui.
- Recharts for data visualisation.

Backend:
- Node.js.
- TypeScript.
- Express.js or the existing backend framework.
- Prisma ORM.

Database:
- PostgreSQL.

API:
- REST API with clearly documented endpoints.

Additional considerations:
- Secure authentication.
- Role-based access control.
- Input validation.
- Financial transaction integrity.
- Audit logging.
- Background processing for integrations.
- Secure file management.
- Database transactions.
- Error handling.
- API documentation.

Do not introduce unnecessary technologies or replace working project infrastructure without justification.

# 10. DATABASE DESIGN

Produce a comprehensive relational database design.

Identify the required entities, relationships, constraints, and indexes.

Consider entities such as:

- Users.
- Roles.
- Permissions.
- Investors.
- Investor accounts.
- Funds.
- Portfolios.
- Assets.
- Asset categories.
- Investment holdings.
- Investment transactions.
- Subscriptions.
- Redemptions.
- Unit allocations.
- NAV records.
- Unit prices.
- Capital calls.
- Contributions.
- Distributions.
- Dividends.
- General Ledger accounts.
- Journal entries.
- Journal lines.
- Account mappings.
- Market prices.
- Custodians.
- Integration configurations.
- Synchronisation records.
- Audit logs.
- Supporting documents.

These are proposed entities, not a final mandatory schema. Refine them based on the actual financial workflows.

Pay particular attention to:
- Double-entry accounting.
- Decimal precision for financial values.
- Currency handling.
- Transaction status.
- Historical valuations.
- Data integrity.
- Referential integrity.
- Auditability.
- Prevention of duplicate financial transactions.

Produce an ER diagram and explain the important relationships.

# 11. SECURITY AND FINANCIAL CONTROLS

The system handles sensitive investor and financial records.

Design with the following controls:

- Secure authentication.
- Role-based access control.
- Least-privilege permissions.
- Server-side authorization.
- Audit trails.
- Secure session management.
- Input validation.
- Protection against common web vulnerabilities.
- Sensitive data protection.
- Financial transaction approval.
- Segregation of duties.
- Prevention of unauthorised journal modifications.
- Immutable or tamper-evident financial audit history.
- Secure integration credentials.
- Backup and recovery considerations.

Design appropriate maker-checker workflows for sensitive financial operations.

Users who initiate certain transactions should not automatically be able to approve those same transactions unless an explicitly authorised business rule permits it.

# 12. USER EXPERIENCE REQUIREMENTS

The application must be intuitive even for finance and investment professionals who are not technically inclined.

For every important screen, consider:

- What information does the user need immediately?
- What is the primary action?
- What information is secondary?
- What validations are necessary?
- What happens when there is no data?
- What happens when a transaction fails?
- What happens when approval is pending?
- How does the user access historical information?

Minimise unnecessary clicks.

Use contextual actions, meaningful page headings, breadcrumbs, helpful tooltips, and clear feedback messages.

Do not overload individual screens with too much information.

# 13. REQUIRED DESIGN DELIVERABLES

Before writing application code, produce the following:

**Deliverable 1: Product Requirements Document**
- Project objectives.
- User types.
- Functional requirements.
- Non-functional requirements.
- Module descriptions.
- Business workflows.
- Assumptions and outstanding questions.

**Deliverable 2: Information Architecture**
- Complete navigation hierarchy.
- Module relationships.
- Screen inventory.
- User access levels.

**Deliverable 3: User Journey and Workflow Design**
- Investor onboarding.
- Subscription and redemption.
- Portfolio management.
- Investment transactions.
- NAV calculation.
- Capital calls and distributions.
- General Ledger posting.
- TradeStratix integration.

**Deliverable 4: Complete UI/UX Design**
- Login experience.
- Main application shell.
- Executive dashboard.
- Every module's main screen.
- Create and edit forms.
- Detail pages.
- Tables and filters.
- Modals and confirmation dialogs.
- Reports and analytics.
- Administration interfaces.

**Deliverable 5: Design System**
- Colour palette.
- Typography.
- Spacing.
- Component library.
- Buttons.
- Forms.
- Tables.
- Charts.
- Responsive behaviour.

**Deliverable 6: System Architecture**
- Frontend architecture.
- Backend architecture.
- Database architecture.
- API structure.
- Integration architecture.
- Security architecture.

**Deliverable 7: Database Design**
- ER diagram.
- Entity descriptions.
- Relationships.
- Important constraints.
- Financial data handling.

**Deliverable 8: Implementation Roadmap**
- Development phases.
- Module dependencies.
- Recommended implementation sequence.
- Testing requirements.
- Deployment considerations.

# 14. DESIGN EXECUTION INSTRUCTIONS

Work systematically.

PHASE 1: Inspect the repository and understand the existing project.

PHASE 2: Analyse the requirements and identify missing business information.

PHASE 3: Produce the complete product and system architecture.

PHASE 4: Establish the visual design system.

PHASE 5: Design the application shell and navigation.

PHASE 6: Design the dashboard and all ten functional modules.

PHASE 7: Design workflows, tables, forms, reports, and interaction states.

PHASE 8: Review the entire design for consistency, usability, and completeness.

Do not stop after creating the dashboard.

Do not create only static mockups of a few pages.

Every module must receive sufficient design attention.

If implementation is subsequently authorised, the design should be sufficiently detailed to guide development without repeatedly redesigning the application.

# 15. FINAL QUALITY EXPECTATION

The final product should resemble a premium institutional investment management platform.

It should be suitable for a professional asset management organisation handling multiple portfolios, investment funds, investors, financial transactions, and accounting records.

The interface must communicate:
- Trust.
- Accuracy.
- Financial transparency.
- Professionalism.
- Security.
- Operational efficiency.

Think of this as designing a complete commercial financial product, not a student project or a simple CRUD application.

**FINAL INSTRUCTION: Start by inspecting the repository, then prepare the full design specification and implementation blueprint. Do not begin full backend implementation until the design and architecture have been reviewed and approved.**
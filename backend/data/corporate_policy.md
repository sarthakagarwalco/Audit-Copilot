# Corporate Procurement & Expense Policy (FIN-POL-2026)

## Section 1.1 - Purpose, Scope, and Audit Authority
This Corporate Procurement & Expense Policy governs all vendor disbursements, employee reimbursements, corporate card charges, and purchase orders across all operating departments (IT, Marketing, Operations, Finance, HR, and Travel). Internal Audit retains unrestricted authority to review all ledger transactions, inspect ERP approval logs, suspend suspect disbursements, and escalate policy breaches to the Audit Committee and VP of Finance.

## Section 2.1 - Approval Thresholds and Sign-Off Matrix
All corporate expenditures must obtain documented approval in the Enterprise Resource Planning (ERP) system prior to disbursement or within 24 hours for emergency operational charges:
- Tier 1 ($0.01 to $1,499.99): Automated budget-owner or direct Manager approval required.
- Tier 2 ($1,500.00 to $4,999.99): Department Director approval required in the ERP system (`Director` role or higher).
- Tier 3 ($5,000.00 to $24,999.99): Vice President (`VP`) sign-off strictly required before payment release.
- Tier 4 ($25,000.00 and above): Chief Financial Officer (`CFO`) and Procurement Committee dual authorization required.
Transactions lacking an `Approved` ERP status (`Missing` or `Pending`) at the time of audit review constitute an immediate internal control deficiency.

## Section 2.2 - Anti-Split-Billing and Structuring Prohibition
Employees, budget owners, and vendors are strictly prohibited from splitting, dividing, or structuring a single purchase, engagement, or invoice into multiple smaller transactions to circumvent Tier 3 ($5,000 VP sign-off) or Tier 4 ($25,000 CFO) approval thresholds. Specifically, submitting two or more transactions to the same vendor by the same employee within any rolling 48-hour window where individual amounts fall between $3,500.00 and $4,999.99 and the aggregate exceeds $5,000.00 is classified as presumptive threshold splitting (structuring) and requires mandatory escalation to the Audit Lead and compliance review.

## Section 3.1 - Duplicate Payment and Invoice Controls
Accounts Payable and department spenders must verify invoice uniqueness before posting. Submitting or paying identical amounts to the same vendor within a 7-day calendar window—especially with matching or suffixed invoice numbers (such as `-A`, `-R`, `REV`, or trailing letter variants)—is prohibited under duplicate payment controls. All suspected duplicate disbursements must be placed on immediate payment hold, reconciled against vendor statements, and recovered if double-disbursed.

## Section 4.1 - Approved Vendor Onboarding and Risk Tiering
All disbursements exceeding $500.00 must be directed exclusively to vendors that have completed Know-Your-Vendor (KYV) compliance onboarding (`is_approved = 1`) in the Master Vendor File. Engaging unapproved vendors (`is_approved = 0`) or vendors classified as `High` risk tier without a documented Procurement exception waiver is a material policy violation. High-risk vendors are subject to enhanced scrutiny for duplicate billing, abnormal invoice sizing, and off-hours posting activity.

## Section 5.1 - Weekend and After-Hours Posting Policy
Standard corporate accounting and procurement postings must occur during regular business hours (Monday through Friday, 06:00 to 22:00 local corporate time). Any high-value transaction exceeding $2,000.00 posted on a Saturday or Sunday, or posted between 23:00 and 05:00 on any day, is flagged as an irregular off-hours entry. Off-hours high-value postings require explicit business justification, verified ERP approval from an executive approver, and validation against potential unauthorized account access or automated batch-bypass fraud.

## Section 6.1 - Category Spend Limits and Outlier Investigation
Departmental expenditures must conform to historical category benchmarks and approved quarterly budgets. Any single transaction exceeding 3.5 standard deviations above the corporate category mean (Z-score > 3.5) is classified as a statistical spend outlier. Auditors must verify whether the charge corresponds to an approved Tier 3/Tier 4 capital project or represents unapproved scope creep, misclassified asset purchase, or erroneous billing.

## Section 7.1 - Travel, Hospitality, and Departmental Expense Governance
Travel, lodging, and client hospitality charges must adhere to reasonable commercial rates and include itemized receipts. Expenses submitted under Travel or Marketing exceeding $3,000.00 per transaction require detailed business-purpose descriptions naming attendees or project codes. Vague or generic descriptions combined with missing ERP approvals elevate transaction risk to HIGH.

## Section 8.1 - Segregation of Duties (SoD) and Self-Approval Ban
No employee may approve, modify, or override ERP controls for their own reimbursement or a vendor invoice they originated (`employee_id` must never match `approver_id`). Any instance where ERP approval records are missing, stale, or exhibit segregation-of-duties conflicts must be escalated immediately for forensic ledger verification.

## Section 9.1 - Record Retention, Audit Trail, and Escalation Protocol
All flagged exceptions must undergo documented review in AuditCopilot. False positives may only be closed (`APPROVED_FALSE_POSITIVE`) when corroborating ERP approvals, approved vendor status, and legitimate business rationale are verified. Confirmed or high-risk anomalies—including unapproved vendors, missing VP sign-offs, duplicate invoices, or split-billing patterns—must be escalated (`ESCALATED`) to the Audit Lead with specific policy clause citations and recovery/remediation actions.

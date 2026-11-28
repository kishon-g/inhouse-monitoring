# support Specification

## Purpose
TBD - created by archiving change in-app-support-dialog. Update Purpose after archive.

## Requirements

### Requirement: In-App Support Request Dialog
The system SHALL provide an in-app **Support** modal dialog accessible to all authenticated users (`SUPER_ADMIN`, `ADMIN`, `USER`) from the Top Bar **Help → Support** menu item, containing a **Type of Support** dropdown, a **Subject** text input, a **Message** textarea limited to 1,000 characters with a live character counter, and **Cancel** and **Submit** actions.

#### Scenario: User opens the Support dialog from the Top Bar
- **WHEN** an authenticated user opens the Top Bar **Help** menu and selects **Support**
- **THEN** a modal dialog opens over the current route displaying the **Type of Support** dropdown, **Subject** input, **Message** textarea with a `0 / 1000` counter, and **Cancel** and **Submit** buttons

#### Scenario: Support Type dropdown offers structured categories
- **WHEN** the user opens the **Type of Support** dropdown in the Support dialog
- **THEN** the dropdown lists localized options for **Feature Request**, **Report a Bug**, **Technical Support**, **Account & Access**, **General Inquiry**, and **Other**

#### Scenario: Cancel closes the dialog and resets inputs
- **WHEN** the user enters text into the Support dialog and clicks **Cancel** (or closes the dialog)
- **THEN** the dialog closes without sending a request and clears all form fields and validation errors for the next open

### Requirement: Support Request Validation and Character Limit
The system SHALL validate support submissions on both client and server, requiring a valid support type, a trimmed subject between 3 and 150 characters, and a trimmed message between 10 and 1,000 characters.

#### Scenario: Message input enforces 1,000-character maximum
- **WHEN** a user types or pastes text into the **Message** textarea
- **THEN** the textarea caps input at 1,000 characters and displays the live count (`<count> / 1000`), and the server rejects any payload whose trimmed message exceeds 1,000 characters

#### Scenario: Incomplete or invalid submission is blocked with inline errors
- **WHEN** a user submits the Support dialog without selecting a support type, with a subject shorter than 3 characters, or with a message shorter than 10 characters
- **THEN** the submission is blocked and localized field-level validation messages are displayed

### Requirement: Authenticated Support Submission and Audit Trail
The system SHALL require an active authenticated session to submit a support request, deliver the request to the administrator inbox configured in `ADMINISTRATOR_EMAIL`, and record a `support.submitted` audit log entry without storing the full message body in the audit log.

#### Scenario: Authenticated user submits a valid support request
- **WHEN** an authenticated user fills out a valid support type, subject, and message and clicks **Submit**
- **THEN** the server dispatches the formatted support email to `ADMINISTRATOR_EMAIL`, records a `support.submitted` entry in `audit_log` with the support type, subject, and message length, closes the dialog, resets the form, and shows a localized success toast

#### Scenario: Unauthenticated support submission is rejected
- **WHEN** an unauthenticated caller invokes the support submission endpoint
- **THEN** the server rejects the request with an unauthorized error and sends no email

#### Scenario: Missing administrator email configuration fails cleanly
- **WHEN** an authenticated user submits a valid support request while `ADMINISTRATOR_EMAIL` is not configured on the server
- **THEN** the server returns a safe, user-facing error without exposing environment variable details, the dialog stays open preserving the user's input, and an error toast is displayed

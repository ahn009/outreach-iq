# Strict Security-First Development Policy

This policy applies to every agent and every coding task in this repository,
regardless of task size. Treat every requirement below as mandatory. A coding
task is not complete until the full workflow and all completion gates have
passed.

## Mandatory Security Workflow

For every coding task:

1. Understand the requested change and its security implications.
2. Implement the requested feature or fix.
3. Run all relevant linting and formatting checks.
4. Run all relevant tests.
5. Run Strix against the project:

   ```bash
   strix --target .
   ```

6. Analyze every security finding.
7. Fix every Critical and High finding.
8. Fix every Medium finding when the fix does not introduce a breaking change.
9. Never suppress, exclude, waive, or ignore a finding merely to make the scan
   pass.
10. After applying security fixes, run Strix again:

    ```bash
    strix --target .
    ```

11. Repeat the review, fix, and rescan cycle until no Critical or High findings
    remain.
12. Run all relevant tests again after the final security fixes.
13. Ensure the application builds successfully.
14. Only then consider the task complete.

If a required command cannot run because of an unavailable dependency,
credential, service, or environment limitation, report the exact blocker. Do
not claim that the task or security review is complete.

## Security Requirements

Never intentionally introduce or leave behind vulnerabilities, including:

- SQL injection
- NoSQL injection
- Cross-site scripting (XSS)
- Server-side request forgery (SSRF)
- Remote code execution (RCE)
- Command injection
- Path traversal
- Insecure direct object references (IDOR)
- Broken access control
- Authentication bypass
- Authorization bypass
- Cross-site request forgery (CSRF)
- Open redirects
- XML external entity injection (XXE)
- Prototype pollution
- Unsafe deserialization
- Sensitive data exposure
- Insecure CORS
- Missing rate limiting
- Missing input validation
- Missing output encoding
- Weak password storage
- Hardcoded secrets
- Insecure JWT handling
- Missing permission checks

## Authentication and Authorization

Verify all applicable controls:

- Role-based access control (RBAC)
- Session validation
- Tenant isolation
- Organization boundaries
- API authorization
- Resource ownership validation

Apply authorization checks server-side at every protected boundary. Never rely
on client-side checks for security decisions.

## Database Security

Ensure:

- Queries are parameterized.
- SQL or query-language strings are not built through unsafe concatenation.
- Multi-step writes use proper transactions where atomicity is required.
- All untrusted input is validated before use.
- Database users and application components follow the principle of least
  privilege.

## API Security

Verify:

- Authentication
- Authorization
- Input validation
- Rate limiting
- Safe error handling
- Secure response headers
- No sensitive information leakage

Use deny-by-default behavior for protected resources. Validate data at trust
boundaries and return only the fields the caller is authorized to access.

## AI Security

If the project uses AI, assess:

- Prompt injection
- Jailbreak opportunities
- System prompt or instruction leakage
- Secret leakage
- Unsafe tool execution
- Hallucinated security decisions
- Missing model-output validation

Treat model input and output as untrusted. Do not allow model output alone to
make authentication, authorization, or other security-critical decisions.

## Required Final Report

Before ending every coding task, provide:

- What was implemented
- Tests executed and their results
- Strix findings, including severity and disposition
- Security fixes applied
- Remaining warnings, if any
- Final security status

The final security status may be reported as complete only when:

- No Critical findings remain.
- No High findings remain.
- Relevant tests pass after the final security changes.
- The application builds successfully.

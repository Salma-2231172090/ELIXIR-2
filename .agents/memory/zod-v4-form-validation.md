---
name: Zod v4 form validation
description: Compatibility notes for mapping Zod v4 issues to React Hook Form field errors.
---

When adding account-form validation, use an explicit `safeParse`/`safeParseAsync` result mapping while the installed `@hookform/resolvers` version cannot map Zod v4 issues into field errors.

**Why:** Submitting invalid account fields raised the Zod issues as a runtime error instead of showing inline errors. The compatible resolver version was not installed in the storefront package, and package installation was outside the requested scope.

**How to apply:** Verify the installed resolver and Zod versions before reusing `zodResolver` for a Zod v4 schema. Keep invalid messages attached to the correct field and avoid exposing raw validation or provider errors.

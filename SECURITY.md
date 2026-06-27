# Security

This repository is synthetic-only public demo code.

Before release, verify:

```bash
rg -n -i "secret|token|password|api[_-]?key|bearer|cookie|account|broker|webhook|/Users/|live|place_order|submit_order" .
```

Expected result: no live credentials, no private paths, no account identifiers,
and no execution endpoints. Placeholder and explanatory matches must remain
generic.

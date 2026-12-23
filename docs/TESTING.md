# Testing — action inventory

Every action a user or caller can take, the automated test that covers it, or
**uncovered**. "Automated" means a script that decides pass or fail with no
person reading a screenshot; the ones marked *needs a gateway* are run by hand
against a gateway, not by CI. The only CI gate is the shared lint workflow.

| Action | Covered by |
| --- | --- |
| Open Setup and read the checklist | `tests/test_setup_webdev.py` (the WebDev row only); `tools/verify-setup.js` measures the screen, *needs a gateway* |
| Setup: WebDev module missing or not running | `tests/test_setup_webdev.py` |
| Setup: create the tag provider | uncovered. `tests/test_provider_tuning.py` checks the config body has the store off; creating it on a gateway was only run by hand |
| Setup: write the plant tags | `tests/test_provider_tuning.py` checks the definitions (133 timer-written tags None, five selectors default); the write itself is uncovered |
| Setup: create the database, journal profile and tables, schedules, users, rosters, history | uncovered |
| Gateway start or project scan on a provider set up by an earlier version | `tests/test_provider_tuning.py` (`tuneProvider`, shimmed `system`); on a real gateway `tools/check-gateway-writes.js` only sees the result |
| Disk writes and tag persistence stay low | `tools/check-gateway-writes.js`, *needs a gateway and Playwright*: store off, three timer-written tags None, under 5 MiB a minute. **Only this check covers it** |
| Pick a demo scenario, Reset plant | uncovered |
| Switch site, pick a theme | `tools/theme-check.js`, *needs a gateway* (themes only); site switch uncovered |
| Overview, Status, Journal, Metrics, Analytics, Notifications, People & Shifts screens | `tools/layout-check.js`, *needs a gateway* (no hairline scrolling only); their data and behaviour uncovered |
| Acknowledge alarms | uncovered |
| Headless admin endpoint (`status`, `check`, `fix`, `persistence`, and the rest) | uncovered, apart from being driven by hand while checking the above |
| Import the project zip on a blank gateway | `tools/import-project.js`, *needs a gateway* (drives the import and fails if it does not register; what the imported project then does is uncovered) |
| Edge build | uncovered |

What the two new checks cover and nothing else does: `tests/test_provider_tuning.py`
(provider tuning, run with `python3 -m unittest discover -s tests`) and
`tools/check-gateway-writes.js`.

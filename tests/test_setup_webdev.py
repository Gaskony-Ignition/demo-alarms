"""Setup's WebDev row, run under CPython against a shimmed `system`.

Run: python3 -m unittest discover -s tests
"""
import os
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = os.path.join(ROOT, "project", "ignition", "script-python", "AlarmDemo", "setup", "code.py")


def load(modules):
    """Execute setup/code.py with `system` and the sibling modules stubbed; `modules` are getModules() rows."""
    lang = types.ModuleType("java.lang")
    lang.Throwable = type("Throwable", (Exception,), {})
    sys.modules["java"] = types.ModuleType("java")
    sys.modules["java.lang"] = lang
    log = types.SimpleNamespace(warn=lambda m: None, info=lambda m: None, error=lambda m: None)
    system = types.SimpleNamespace(
        util=types.SimpleNamespace(getLogger=lambda n: log, getModules=lambda: modules),
        dataset=types.SimpleNamespace(toPyDataSet=lambda rows: rows))
    alarmdemo = types.SimpleNamespace(
        alarms=types.SimpleNamespace(db=lambda: "AlarmDemoDB", PROVIDER="AlarmDemo"),
        roster=types.SimpleNamespace(SCHEDULES=[], ROSTERS=[]))
    ns = {"system": system, "AlarmDemo": alarmdemo, "unicode": str}
    with open(CODE) as f:
        exec(compile(f.read(), CODE, "exec"), ns)
    return types.SimpleNamespace(**ns)


class TestWebdevRow(unittest.TestCase):
    def test_not_installed(self):
        s = load([{"Id": "com.inductiveautomation.perspective", "State": "ACTIVE"}])
        ok, detail = s._webdevCheck()
        self.assertFalse(ok)
        self.assertIn("not installed", detail)
        self.assertIn("Config, System, Modules", detail)

    def test_installed_but_not_active(self):
        s = load([{"Id": "com.inductiveautomation.webdev", "State": "FAULTED"}])
        ok, detail = s._webdevCheck()
        self.assertFalse(ok)
        self.assertIn("faulted", detail)

    def test_active(self):
        s = load([{"Id": "com.inductiveautomation.webdev", "State": "ACTIVE"}])
        self.assertTrue(s._webdevCheck()[0])

    def test_row_is_listed_check_only(self):
        s = load([])
        row = [i for i in s.ITEMS if i[0] == "webdev"]
        self.assertEqual(len(row), 1)
        self.assertIsNone(row[0][3])   # Setup never tries to install a module
        self.assertNotIn("webdev", s.FIXABLE)


if __name__ == "__main__":
    unittest.main()

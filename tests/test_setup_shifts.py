"""Who Setup puts on a shift, on a gateway with and without the Alarm Notification module, run under CPython.

Run: python3 -m unittest discover -s tests
"""
import unittest

from test_setup_webdev import load


def setup(has_notification):
    """setup/code.py with a roster module that records what it was asked to do."""
    s = load([])
    calls = []
    g = s._peopleFix.__globals__
    roster = g["AlarmDemo"].roster
    roster.ensureSchedules = lambda: calls.append("schedules")
    roster.ensureUsers = lambda: calls.append("users")
    roster.applyDefaultSchedules = lambda: calls.append("shifts reset")
    roster.setup = lambda force: calls.append("roster.setup(%s)" % force) or {}
    g["_hasAlarmNotification"] = lambda: has_notification
    return s, calls


class TestPeopleFix(unittest.TestCase):
    def test_without_the_module_create_does_not_reset_shifts(self):
        # the rosters row is never ready on such a gateway, so every press of Set up this gateway comes through here
        s, calls = setup(False)
        self.assertIn("rosters skipped", s._peopleFix())
        self.assertEqual(calls, ["schedules", "users"])

    def test_without_the_module_reset_does(self):
        s, calls = setup(False)
        s._peopleFix(True)
        self.assertEqual(calls, ["schedules", "users", "shifts reset"])

    def test_with_the_module_force_is_passed_on(self):
        s, calls = setup(True)
        s._peopleFix()
        s._peopleFix(True)
        self.assertEqual(calls, ["roster.setup(False)", "roster.setup(True)"])


if __name__ == "__main__":
    unittest.main()

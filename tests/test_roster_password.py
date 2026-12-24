"""The password Setup gives each demo user, under CPython against a shimmed `system`.

The gateway's default user source refuses a password with four of one character in a row, and a
UUID has one about once in 140 draws, so about one Setup in twenty came back a person short.
Run: python3 -m unittest discover -s tests
"""
import os
import re
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = os.path.join(ROOT, "project", "ignition", "script-python", "AlarmDemo", "roster", "code.py")


class FakeUser(object):
    def __init__(self):
        self.props = {}

    def set(self, key, value):
        self.props[key] = value

    def addContactInfo(self, kind, value):
        pass


def load(draws):
    """Execute roster/code.py with `system` stubbed; java.util.UUID.randomUUID() returns `draws` in turn."""
    queue = list(draws)
    uuid = types.ModuleType("java.util")
    uuid.UUID = types.SimpleNamespace(randomUUID=lambda: queue.pop(0))
    lang = types.ModuleType("java.lang")
    lang.Throwable = type("Throwable", (Exception,), {})
    java = types.ModuleType("java")
    java.util, java.lang = uuid, lang
    sys.modules["java"], sys.modules["java.util"], sys.modules["java.lang"] = java, uuid, lang
    log = types.SimpleNamespace(warn=lambda m: None, info=lambda m: None, error=lambda m: None)
    created = []

    def addUser(source, user):
        created.append(user)
        return types.SimpleNamespace(getErrors=lambda: [])

    system = types.SimpleNamespace(
        util=types.SimpleNamespace(getLogger=lambda n: log),
        user=types.SimpleNamespace(getNewUser=lambda source, name: FakeUser(), addUser=addUser))
    ns = {"system": system, "unicode": str}
    with open(CODE) as f:
        exec(compile(f.read(), CODE, "exec"), ns)
    return ns, created, queue


class TestPassword(unittest.TestCase):
    def test_a_draw_with_four_in_a_row_is_redrawn(self):
        bad = "12345678-0000-4abc-8def-123456789abc"      # four zeros: the policy refuses it
        also_bad = "12345678-1234-4abc-8fff-ffff56789abc"  # fffff: five in a row
        good = "12345678-1234-4abc-8def-123456789abc"
        ns, created, queue = load([bad, also_bad, good])
        self.assertEqual(ns["_addPerson"]("jsmith", "Jordan Smith", "j@example.test", "+1 555 0100", "Day Shift"), 1)
        self.assertEqual(created[0].props["password"], good)
        self.assertEqual(queue, [], "the bad draws were consumed, not skipped")

    def test_the_password_has_no_run_of_four_whatever_is_drawn(self):
        draws = ["aaaaaaaa-1111-4222-8333-444444444444"] * 5 + ["abcdef01-2345-4678-89ab-cdef01234567"]
        ns, created, _ = load(draws)
        ns["_addPerson"]("achen", "Alex Chen", "a@example.test", "+1 555 0101", "Night Shift")
        self.assertIsNone(re.search(r"(.)\1\1\1", created[0].props["password"]))

    def test_a_run_of_three_is_kept(self):
        # The policy's limit is four; a run of three is a good password and is not redrawn.
        three = "12345678-1234-4abc-8def-111456789abc"
        ns, created, queue = load([three, "12345678-1234-4abc-8def-123456789abc"])
        ns["_addPerson"]("bkhan", "Billie Khan", "b@example.test", "+1 555 0102", "Day Shift")
        self.assertEqual(created[0].props["password"], three)
        self.assertEqual(len(queue), 1, "the run of three was not redrawn")


if __name__ == "__main__":
    unittest.main()

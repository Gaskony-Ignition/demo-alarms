"""journalq's rounding of the daily acknowledgement time, under CPython against a shimmed `system`.

The SQL analytics round with SQLite's ROUND (half up on the decimal digits); Python's round() takes the binary value
and answers 67.5 for 67.55 where SQLite answers 67.6, so on a day whose average fell on such a figure the two
analytics (?cmd=parity) disagreed. Run: python3 -m unittest discover -s tests
"""
import os
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = os.path.join(ROOT, "project", "ignition", "script-python", "AlarmDemo", "journalq", "code.py")


def load():
    log = types.SimpleNamespace(warn=lambda m: None, info=lambda m: None, error=lambda m: None)
    system = types.SimpleNamespace(util=types.SimpleNamespace(getLogger=lambda n: log))
    ns = {"system": system, "AlarmDemo": types.SimpleNamespace(), "unicode": str}
    with open(CODE) as f:
        exec(compile(f.read(), CODE, "exec"), ns)
    return ns


class TestRounding(unittest.TestCase):
    def test_half_rounds_up_as_sqlite_does(self):
        r = load()["_sqlRound"]
        self.assertEqual(r(67.55, 1), 67.6)       # Python's round(67.55, 1) is 67.5
        self.assertEqual(r(67.54, 1), 67.5)
        self.assertEqual(r(0.05, 1), 0.1)
        self.assertEqual(r(124.0338, 1), 124.0)

    def test_the_daily_ack_time_uses_it(self):
        src = open(CODE).read()
        self.assertIn("_sqlRound((sums[k] / float(counts[k])) / 60000.0, 1)", src)


if __name__ == "__main__":
    unittest.main()

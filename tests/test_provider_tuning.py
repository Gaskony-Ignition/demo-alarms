"""Setup's provider tuning, run under CPython against a shimmed `system`.

A provider and tags made by an earlier version have the tag reference store on and the timer-written tags
persisted; the PlantSim timer calls AlarmDemo.setup.tuneProvider() to fix an existing gateway once per start.
Each test below was also run against a deliberately broken copy of code.py and failed there; the commit message
names the breaks.

Run: python3 -m unittest discover -s tests
"""
import os
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETUP = os.path.join(ROOT, "project", "ignition", "script-python", "AlarmDemo", "setup", "code.py")
TAGDATA = os.path.join(ROOT, "project", "ignition", "script-python", "AlarmDemo", "tagdata", "code.py")


class JBool(object):
    """What system.util.jsonDecode gives for a JSON boolean: never `is False`, equal only as text."""

    def __init__(self, value):
        self.value = value

    def __str__(self):
        return "true" if self.value else "false"


class Quality(object):
    def __init__(self, good):
        self.good = good

    def isGood(self):
        return self.good


class Resource(object):
    def __init__(self, config):
        self.config = config

    def getConfig(self):
        return self.config

    def getSignature(self):
        return "sig"


class Gateway(object):
    def __init__(self, store=True, provider=True, edge=False, existing=None, bad_probes=0, fail=False):
        self.store = store
        self.provider = provider
        self.edge = edge
        self.existing = existing if existing is not None else []
        self.bad_probes = bad_probes
        self.fail = fail
        self.now = 5000000
        self.replaces = []
        self.configures = []
        self.logs = []

    def system(self):
        gw = self

        def get_resource(moduleId, typeId, name):
            if not gw.provider:
                raise RuntimeError("no such resource")
            return Resource({"profile": {"enableTagReferenceStore": JBool(gw.store) if isinstance(gw.store, bool) else gw.store,
                                         "type": "STANDARD"},
                             "settings": {"valuePersistence": "Database"}})

        def replace(moduleId, typeId, name, config, signature, actor):
            gw.replaces.append(config)
            gw.store = config["profile"]["enableTagReferenceStore"]

        def configure(base, tags, mode):
            if gw.fail:
                raise RuntimeError("provider not ready")
            gw.configures.append((base, tags, mode))

        def exists(path):
            # The provider root: False while the provider restarts after an edit, True once it is back.
            if gw.bad_probes:
                gw.bad_probes -= 1
                return False
            return True

        class Date(object):
            def getTime(self):
                return gw.now

        log = types.SimpleNamespace(**{n: (lambda m, n=n: gw.logs.append((n, m))) for n in ("info", "warn", "error")})
        return types.SimpleNamespace(
            config=types.SimpleNamespace(getResource=get_resource, replace=replace),
            tag=types.SimpleNamespace(configure=configure, exists=exists,
                                      getConfiguration=lambda base, recursive: [{"name": "", "tagType": "Provider", "tags": gw.existing}]),
            util=types.SimpleNamespace(getLogger=lambda n: log, jsonEncode=lambda o: o, jsonDecode=lambda o: o),
            date=types.SimpleNamespace(now=lambda: Date()))


def load(gateway):
    """Execute setup/code.py with `system` and the sibling AlarmDemo modules stubbed; tagdata is the real file."""
    lang = types.ModuleType("java.lang")
    lang.Throwable = type("Throwable", (Exception,), {})
    lang.Thread = types.SimpleNamespace(sleep=lambda ms: setattr(gateway, "now", gateway.now + ms))
    sys.modules["java"] = types.ModuleType("java")
    sys.modules["java.lang"] = lang
    tagdata_ns = {}
    with open(TAGDATA) as f:
        exec(compile(f.read(), TAGDATA, "exec"), tagdata_ns)
    alarmdemo = types.SimpleNamespace(
        alarms=types.SimpleNamespace(db=lambda: "AlarmDemoDB", PROVIDER="AlarmDemo"),
        roster=types.SimpleNamespace(SCHEDULES=[], ROSTERS=[]),
        edition=types.SimpleNamespace(isEdge=lambda: gateway.edge),
        tagdata=types.SimpleNamespace(tags=tagdata_ns["tags"]))
    ns = {"system": gateway.system(), "AlarmDemo": alarmdemo, "unicode": str}
    with open(SETUP) as f:
        exec(compile(f.read(), SETUP, "exec"), ns)
    return types.SimpleNamespace(**ns)


def leaves(tags, path=""):
    for tag in tags:
        if tag.get("tagType") == "Folder":
            for leaf in leaves(tag["tags"], path + tag["name"] + "/"):
                yield leaf
        else:
            yield path + tag["name"], tag


def as_existing(tags, persistence=None):
    """What getConfiguration returns for tags Setup wrote: the definitions, minus valuePersistence unless given."""
    out = []
    for tag in tags:
        node = {k: v for k, v in tag.items() if k not in ("valuePersistence", "tags")}
        if tag["tagType"] == "Folder":
            node["tags"] = as_existing(tag["tags"], persistence)
        elif persistence is not None:
            node["valuePersistence"] = persistence
        out.append(node)
    return out


class TestTagDefinitions(unittest.TestCase):
    def test_only_the_selectors_a_person_sets_keep_the_default(self):
        s = load(Gateway())
        default = sorted(p for p, t in leaves(s.AlarmDemo.tagdata.tags()) if "valuePersistence" not in t)
        self.assertEqual(default, ["Plant/DemoScenario", "Plant/DemoScenarioActive", "Plant/PlantMode",
                                   "Utilities/DemoScenario", "Utilities/DemoScenarioActive"])
        for path, tag in leaves(s.AlarmDemo.tagdata.tags()):
            if "valuePersistence" in tag:
                self.assertEqual(tag["valuePersistence"], "None", path)

    def test_new_provider_has_the_store_off(self):
        s = load(Gateway())
        self.assertIs(s.TAG_PROVIDER_CONFIG["profile"]["enableTagReferenceStore"], False)


class TestTuneProvider(unittest.TestCase):
    def test_store_on_is_turned_off_once(self):
        gw = Gateway(store=True)
        s = load(gw)
        s.tuneProvider()
        self.assertEqual(len(gw.replaces), 1)
        self.assertIs(gw.replaces[0]["profile"]["enableTagReferenceStore"], False)
        self.assertEqual(gw.replaces[0]["settings"]["valuePersistence"], "Database")   # the rest is kept
        for _ in range(5):
            gw.now += 1000
            s.tuneProvider()
        self.assertEqual(len(gw.replaces), 1)

    def test_store_already_off_is_not_edited(self):
        # A decoded boolean is never `is False`; comparing it that way restarts the provider at every start.
        gw = Gateway(store=False)
        load(gw).tuneProvider()
        self.assertEqual(gw.replaces, [])

    def test_edge_provider_is_not_edited(self):
        gw = Gateway(store=True, edge=True)
        load(gw).tuneProvider()
        self.assertEqual(gw.replaces, [])

    def test_waits_for_the_provider_after_the_edit(self):
        gw = Gateway(store=True, bad_probes=3)
        s = load(gw)
        start = gw.now
        s.tuneProvider()
        self.assertEqual(gw.now - start, 1500)

    def test_gives_up_waiting_and_does_not_raise(self):
        gw = Gateway(store=True, bad_probes=10 ** 6)
        s = load(gw)
        start = gw.now
        s.tuneProvider()
        self.assertEqual(gw.now - start, 30000)

    def test_no_provider_yet_looks_again_in_a_minute(self):
        gw = Gateway(provider=False, store=True)
        s = load(gw)
        s.tuneProvider()
        gw.provider = True
        gw.now += 30000
        s.tuneProvider()
        self.assertEqual(gw.replaces, [])                 # still inside the minute
        gw.now += 31000
        s.tuneProvider()
        self.assertEqual(len(gw.replaces), 1)             # Setup has run since: fixed on the retry
        self.assertEqual([n for n, _m in gw.logs if n != "info"], [])   # no provider yet is not a fault

    def test_failure_is_a_warning_and_retried_after_a_minute_not_every_tick(self):
        gw = Gateway(store=False, existing=[], fail=True)
        gw.existing = as_existing(load(gw).AlarmDemo.tagdata.tags())
        s = load(gw)
        for _ in range(30):
            gw.now += 1000
            s.tuneProvider()
        self.assertEqual([n for n, _m in gw.logs].count("warn"), 1)
        gw.fail = False
        gw.now += 31000
        s.tuneProvider()
        self.assertEqual(len(gw.configures), 1)


class TestPersistence(unittest.TestCase):
    def test_existing_tags_get_only_the_one_property_by_merge(self):
        gw = Gateway(store=False)
        s = load(gw)
        gw.existing = as_existing(s.AlarmDemo.tagdata.tags())      # an older install: no valuePersistence
        s.tuneProvider()
        self.assertEqual(len(gw.configures), 1)
        base, patch, mode = gw.configures[0]
        self.assertEqual((base, mode), ("[AlarmDemo]", "m"))
        merged = dict(leaves(patch))
        self.assertEqual(len(merged), 133)
        for path, tag in merged.items():
            self.assertEqual(set(tag), {"name", "valuePersistence"}, path)
            self.assertEqual(tag["valuePersistence"], "None", path)
        self.assertNotIn("Plant/DemoScenario", merged)       # a person's selector is not touched

    def test_nothing_to_merge_makes_no_call(self):
        gw = Gateway(store=False)
        s = load(gw)
        gw.existing = as_existing(s.AlarmDemo.tagdata.tags(), persistence="None")
        s.tuneProvider()
        self.assertEqual(gw.configures, [])

    def test_a_tag_that_is_not_there_is_not_created(self):
        gw = Gateway(store=False)
        s = load(gw)
        gw.existing = as_existing(s.AlarmDemo.tagdata.tags())
        gw.existing = [n for n in gw.existing if n["name"] != "Live"]
        s.tuneProvider()
        paths = dict(leaves(gw.configures[0][1]))
        self.assertFalse([p for p in paths if p.startswith("Live/")])


if __name__ == "__main__":
    unittest.main()

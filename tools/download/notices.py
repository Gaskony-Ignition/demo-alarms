#!/usr/bin/env python3
"""Keep a repo's LICENSE and NOTICE.md inside its project, so every download carries them.

An import on the Projects page keeps no file at the top of a zip but project.json, so the text lives in a script,
projectnotices, which projectdownload adds to the top of each zip it makes.

  notices.py <project folder> <repo folder>            write the script from the repo's LICENSE and NOTICE.md
  notices.py --check <project folder> <repo folder>    exit 1 if the script is missing or not made from them as they are now
"""
import json
import os
import sys

NAMES = ("LICENSE", "NOTICE.md")
RESOURCE = {"scope": "A", "version": 1, "restricted": False, "overridable": True, "files": ["code.py"],
            "attributes": {"lastModification": {"actor": "external", "timestamp": "2026-12-29T00:00:00Z"}}}


def literal(line):
    """The line as an ASCII unicode literal; a character past U+FFFF as one escape, which Jython and Python read alike."""
    return "".join(json.dumps(c)[1:-1] if ord(c) < 0x10000 else "\\U%08x" % ord(c) for c in line)


def script(repo):
    """(the script's text, the names it holds). Every line is an ASCII literal, so the bytes come back as they were."""
    out = ['"""The licence and notice every download of this project carries. Made by tools/download/notices.py from the\n'
           'repo\'s LICENSE and NOTICE.md: change those and make it again, not this."""\n\nFILES = [\n']
    held = []
    for name in NAMES:
        path = os.path.join(repo, name)
        if not os.path.isfile(path):
            continue
        with open(path, "rb") as fh:
            text = fh.read().decode("utf-8")
        held.append(name)
        out.append('\t("%s", [\n' % name)
        out += ['\t\tu"%s",\n' % literal(line) for line in text.split("\n")]
        out.append("\t]),\n")
    out.append("]\n")
    return "".join(out), held


def main(args):
    check = args[:1] == ["--check"]
    if len(args) != 2 + check:
        sys.exit(__doc__)
    project, repo = args[-2:]
    folder = os.path.join(project, "ignition", "script-python", "projectnotices")
    text, held = script(repo)
    if not held:
        sys.exit("notices.py: no LICENSE or NOTICE.md in %s: a project needs at least one for its downloads to carry" % repo)
    path = os.path.join(folder, "code.py")
    if check:
        if not (os.path.isfile(path) and os.path.isfile(os.path.join(folder, "resource.json"))):
            sys.exit("notices.py: missing from the project: %s" % folder)
        with open(path, encoding="utf-8") as fh:
            if fh.read() != text:
                sys.exit("notices.py: %s is not the repo's LICENSE and NOTICE.md as they are now; run notices.py %s %s" % (path, project, repo))
    else:
        os.makedirs(folder, exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
        with open(os.path.join(folder, "resource.json"), "w", encoding="utf-8") as fh:
            fh.write(json.dumps(RESOURCE, indent=2) + "\n")
    print("notices.py: downloads carry %s%s" % (" and ".join(held), "".join("; this repo has no %s" % n for n in NAMES if n not in held)))


if __name__ == "__main__":
    main(sys.argv[1:])

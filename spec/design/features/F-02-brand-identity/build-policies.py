"""Build prototype/assets/policies.js from spec/documents/policies.md (sections 1-8).

Run from the repository root:
    python3 -I spec/design/features/F-02-brand-identity/build-policies.py
Re-run whenever policies.md changes.
"""
import html, json, os, re

ROOT = os.getcwd()
SRC = os.path.join(ROOT, "spec/documents/policies.md")
OUT = os.path.join(ROOT, "spec/design/features/F-02-brand-identity/prototype/assets/policies.js")
IDS = ["booking", "rules", "liability", "release", "gallery", "reviews", "terms", "privacy"]


def inline(t):
    t = html.escape(t, quote=False)
    t = t.replace("( )", "◯").replace("[ ]", "☐")
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w])_(.+?)_(?![\w])", r"<em>\1</em>", t)
    t = re.sub(r"`(.+?)`", r"<code>\1</code>", t)
    return t


def block(lines):
    out, i = [], 0
    while i < len(lines):
        ln = lines[i]
        if not ln.strip() or ln.strip() == "---":
            i += 1
        elif ln.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip("|").split("|")])
                i += 1
            head, body = rows[0], [r for r in rows[2:]]
            out.append('<div class="table-wrap"><table><thead><tr>' + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                       + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body) + "</tbody></table></div>")
        elif re.match(r"^(- |\d+\. )", ln):
            tag = "ol" if ln[0].isdigit() else "ul"
            items = []
            while i < len(lines) and re.match(r"^(- |\d+\. )", lines[i]):
                items.append(re.sub(r"^(- |\d+\. )", "", lines[i]))
                i += 1
            cls = ' class="choices"' if all(x.startswith("( )") for x in items) else ""
            out.append(f"<{tag}{cls}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
        else:
            para = []
            while i < len(lines) and lines[i].strip() and not re.match(r"^(- |\d+\. |\|)", lines[i]):
                para.append(lines[i].strip())
                i += 1
            out.append(f"<p>{inline(' '.join(para))}</p>")
    return "".join(out)


text = open(SRC, encoding="utf-8").read()
version = re.search(r"draft v([\d.]+) \((\d{4}-\d{2}-\d{2})\)", text)
parts = re.split(r"^## (\d)\. (.+)$", text, flags=re.M)
sections = {}
for k in range(1, len(parts), 3):
    n, title, body = int(parts[k]), parts[k + 1].strip(), parts[k + 2]
    if 1 <= n <= 8:
        sections[IDS[n - 1]] = {"title": title, "html": block(body.strip("\n").split("\n"))}
data = {"version": version.group(1), "date": version.group(2), "sections": sections}
with open(OUT, "w", encoding="utf-8") as f:
    f.write("/* Generated from spec/documents/policies.md by build-policies.py. Do not edit by hand. */\n")
    f.write("window.WCS_POLICIES = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")
print("wrote", os.path.relpath(OUT, ROOT), "with", len(sections), "sections, version", data["version"])

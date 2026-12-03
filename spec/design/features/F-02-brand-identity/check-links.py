import os, re, sys
root = sys.argv[1]; bad = []
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith((".html", ".css", ".js")): continue
        p = os.path.join(dp, f); t = open(p).read()
        refs = re.findall(r'(?:href|src)="([^"#]+)"', t) + re.findall(r'url\("?([^")]+)"?\)', t)
        for r in refs:
            if r.startswith(("http", "mailto:", "data:", "file:")) or "${" in r: continue
            base = root if f.endswith(".js") else dp; target = os.path.normpath(os.path.join(base, r.split("?")[0]))
            if not os.path.exists(target): bad.append(f"{p}: {r}")
big = [f for f in os.listdir(os.path.join(root, "photos")) if os.path.getsize(os.path.join(root, "photos", f)) > 600*1024]
print("missing:", bad or "none"); print("photos over 600 KB:", big or "none")

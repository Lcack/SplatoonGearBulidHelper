# -*- coding: utf-8 -*-
"""从 Obsidian 的两个装备文件导出原型用 data.js。

- Gears_Working.md  -> GEARS（进行中，含步骤）
- Gears_Organize.md -> DONE（已完成，含主/副技能）
"""
import json
import os
import re
import sys

PROJECT = r"E:\Splatoon\项目\GearBulidHelper"
VAULT = r"E:\Obsidian Vault\Cygni_Obsidian\Splatoon\Splatoon Gear"
GEAR_DIR = os.path.join(PROJECT, "assets", "gear")   # 项目自带的图片副本
WORKING = os.path.join(VAULT, "Gears_Working.md")
ORGANIZE = os.path.join(VAULT, "Gears_Organize.md")
OUT = os.path.join(PROJECT, "data.js")

SK_RE = re.compile(r"!\[\[([A-Za-z_][A-Za-z0-9_]*)\s+[^\]]*?\.png")
GEAR_IMG_RE = re.compile(r"!\[\[((?:Hed|Clt|Shs)_[A-Za-z0-9]+)\s+[^\]]*?\.png")
GEAR_FILE_RE = re.compile(r"!\[\[((?:Hed|Clt|Shs)_[A-Za-z0-9]+)\s+([^\]]*?)\.png")
TASK_RE = re.compile(r"^- \[([ xX])\]\s*(.*)$")
SEED_RE = re.compile(r"更新\s*(\d+)\s*次种子")
H2_RE = re.compile(r"^##\s+(.*)$")
H1_RE = re.compile(r"^#\s+(.*)$")

DRINK_BY_H1 = {
    "主省": "MainInk_Save", "走速": "HumanMove_Up", "游速": "SquidMove_Up",
    "副省": "SubInk_Save", "SP增": "SpecialIncrease_Up",
    "行动强化": "Action_Up", "SP强": "SpecialSpec_Up",
    "无": "none", "多": "multi",
}
SLOT_BY_PREFIX = {"Hed": "头", "Clt": "身", "Shs": "脚"}


def parse_h2(body):
    body = body.strip()
    num = ""
    m = re.match(r"^(\d+\.\d+)\s*", body)
    if m:
        num = m.group(1)
        body = body[m.end():]
    slot = ""
    m = re.match(r"^(头|身|脚)\s*", body)
    if m:
        slot = m.group(1)
        body = body[m.end():]
    gear = ""
    m = re.search(r"\*([^*]+)\*", body)
    if m:
        gear = m.group(1).strip()
        body = body[:m.start()] + " " + body[m.end():]
    target = re.sub(r"\s+", " ", body).strip()
    return num, slot, gear, target


def parse_step(text, ok):
    """把一条任务文本转成步骤对象。"""
    skills = [m.group(1) for m in SK_RE.finditer(text)]
    if "种子" in text:
        m = SEED_RE.search(text)
        return {"t": "seed", "x": int(m.group(1)) if m else 0, "ok": ok}
    if "碎片替代" in text:
        return {"t": "chunk_replace", "g": skills[0] if skills else "",
                "r": skills[1] if len(skills) > 1 else "", "ok": ok}
    if "碎片" in text:
        return {"t": "chunk", "g": skills[0] if skills else "", "ok": ok}
    if "饮料券获得" in text and "不使用" not in text:
        return {"t": "drink", "d": skills[0] if skills else "",
                "g": skills[1] if len(skills) > 1 else "", "ok": ok}
    if "不使用饮料券" in text:
        return {"t": "no_drink", "g": skills[0] if skills else "", "ok": ok}
    return {"t": "other", "text": text, "ok": ok}


def parse_organize():
    """返回 (done_list, name_to_file)。"""
    rows = []
    target = ""
    with open(ORGANIZE, encoding="utf-8") as fh:
        for raw in fh.read().replace("\r\n", "\n").split("\n"):
            s = raw.rstrip()
            if s.startswith("## "):
                target = s[3:].strip()
                continue
            if not s.startswith("|"):
                continue
            if "装备位置" in s or "排序" in s:
                continue
            if re.fullmatch(r"[|:\-\s]+", s):     # 分隔行
                continue
            cols = [c.strip() for c in re.split(r"(?<!\\)\|", s)]
            cols = [c for c in cols if c != ""]
            if not cols:
                continue
            m = GEAR_IMG_RE.search(s)
            if not m:                              # 没有装备图的行跳过
                continue
            gid = m.group(1)
            ids = [x.group(1) for x in SK_RE.finditer(s)]
            ids = [x for x in ids if not x.startswith(("Hed_", "Clt_", "Shs_"))]
            if not ids:
                continue
            name = ""
            slot = ""
            for c in cols:
                if c in ("头", "身", "脚"):
                    slot = c
                elif c and not c.startswith("![[") and c not in ("✔",):
                    if "Incomplete" not in c and "待插入" not in c:
                        if not name:
                            name = c
            # 名称可能被误判成备注，优先取第 3 列
            name = cols[2] if len(cols) > 2 and not cols[2].startswith("![[") else name
            note = ""
            last = cols[-1] if cols else ""
            if "Incomplete" in last or "✔" in last or "待插入" in last:
                note = last
            rows.append({
                "id": gid,
                "name": name,
                "slot": slot or SLOT_BY_PREFIX.get(gid[:3], ""),
                "file": gid + " " + m.group(0).split(" ", 1)[1].rsplit(".png", 1)[0].split("]]")[0].strip(),
                "main": ids[0],
                "subs": ids[1:],
                "target": target,
                "note": note,
            })
    # 用图片链接里的完整文件名
    with open(ORGANIZE, encoding="utf-8") as fh:
        text = fh.read()
    file_by_id = {}
    for m in re.finditer(r"!\[\[((?:Hed|Clt|Shs)_[A-Za-z0-9]+)\s+([^\]]*?)\.png", text):
        file_by_id[m.group(1)] = m.group(1) + " " + m.group(2).strip() + ".png"
    for r in rows:
        r["file"] = file_by_id.get(r["id"], r["file"])

    # 去重，保留最后一个（文件后半段是合并后的版本）
    dedup = {}
    for r in rows:
        dedup[r["id"]] = r
    # 备注里写了 Incomplete 的其实还没做完，不算已完成
    done = [r for r in dedup.values() if "Incomplete" not in (r.get("note") or "")]
    name_to_file = {r["name"]: (r["id"], r["file"]) for r in done if r["name"]}
    return done, name_to_file


def parse_working(name_to_file):
    gears = []
    drink = "none"
    cur = None
    with open(WORKING, encoding="utf-8") as fh:
        lines = fh.read().replace("\r\n", "\n").split("\n")

    def flush(sec):
        if not sec:
            return
        table, tasks = [], []
        for s in sec["body"]:
            if s.startswith("|"):
                table.append(s)
            elif TASK_RE.match(s):
                tasks.append(s)
        if not table and not tasks:
            return
        gid = ""
        fname = ""
        for row in table:
            m = GEAR_FILE_RE.search(row)
            if m:
                gid = m.group(1)
                fname = m.group(1) + " " + m.group(2).strip() + ".png"
                break
        if not sec["gear"] and table:
            cols = [c.strip() for c in re.split(r"(?<!\\)\|", table[0])]
            cols = [c for c in cols if c]
            if cols and not cols[0].startswith("![["):
                sec["gear"] = cols[0]
                if sec["target"].startswith(cols[0]):
                    sec["target"] = sec["target"][len(cols[0]):].strip()
        if not gid:
            # 表格第一列若是纯文本装备名，用名称补图
            for row in table:
                cols = [c.strip() for c in re.split(r"(?<!\\)\|", row)]
                cols = [c for c in cols if c]
                if cols and not cols[0].startswith("![["):
                    hit = name_to_file.get(cols[0])
                    if hit:
                        gid, fname = hit
                    break
        if not gid:
            hit = name_to_file.get(sec["gear"])
            if hit:
                gid, fname = hit
        if not fname and gid:
            fname = gid + " " + sec["gear"] if sec["gear"] else ""
        if len(sec["target"]) > 40:
            sec["target"] = ""
        steps = []
        for t in tasks:
            m = TASK_RE.match(t)
            ok = 1 if m.group(1) in "xX" else 0
            st = parse_step(m.group(2), ok)
            st["raw"] = m.group(2)
            steps.append(st)

        # 计划技能组合：表格里的图标，第一个技能是主技能，后面是副技能
        sk_ids = []
        for row in table:
            for mm in SK_RE.finditer(row):
                sid = mm.group(1)
                if not sid.startswith(("Hed_", "Clt_", "Shs_")):
                    sk_ids.append(sid)
        plan_main = sk_ids[0] if sk_ids else ""
        plan_subs = sk_ids[1:4] if len(sk_ids) > 1 else []

        gears.append({
            "id": gid,
            "name": sec["gear"] or (gid and sec["num"]) or sec["title"],
            "slot": sec["slot"] or SLOT_BY_PREFIX.get(gid[:3], ""),
            "file": fname,
            "drink": sec["drink"],
            "target": sec["target"],
            "plan": {"main": plan_main, "subs": plan_subs},
            "steps": steps,
        })

    for raw in lines:
        s = raw.rstrip()
        m1 = H1_RE.match(s)
        if m1 and not s.startswith("## "):
            flush(cur)
            cur = None
            t = re.sub(r"^\d+\s*", "", m1.group(1)).replace("饮料", "").strip()
            drink = DRINK_BY_H1.get(t, "other")
            continue
        m2 = H2_RE.match(s)
        if m2:
            flush(cur)
            num, slot, gear, target = parse_h2(m2.group(1))
            cur = {"drink": drink, "num": num, "slot": slot, "gear": gear,
                   "target": target, "title": m2.group(1).strip(), "body": []}
            continue
        if cur is not None:
            cur["body"].append(s)
    flush(cur)
    return gears


def match_index(name, index_by_name):
    """用 934 件索引给没有图片的装备补图，容忍空格和颜色后缀差异。"""
    if not name:
        return None
    if name in index_by_name:
        return index_by_name[name]
    n = name.replace(" ", "")
    for k, v in index_by_name.items():
        if k.replace(" ", "") == n:
            return v
    cands = [(k, v) for k, v in index_by_name.items()
             if n in k.replace(" ", "") or k.replace(" ", "") in n]
    if cands:
        cands.sort(key=lambda kv: abs(len(kv[0].replace(" ", "")) - len(n)))
        return cands[0][1]
    return None


def build_index():
    """从 gear 目录生成完整装备索引，供录入搜索。"""
    index = []
    for fn in os.listdir(GEAR_DIR):
        if not fn.lower().endswith(".png"):
            continue
        m = re.match(r"^((Hed|Clt|Shs)_[A-Za-z0-9]+)\s+(.+)\.png$", fn)
        if not m:
            continue
        index.append({
            "id": m.group(1),
            "name": m.group(3).strip(),
            "slot": SLOT_BY_PREFIX.get(m.group(2), ""),
            "file": fn,
        })
    index.sort(key=lambda x: x["name"])
    return index


def main():
    index = build_index()
    index_by_name = {x["name"]: x for x in index}
    done, _ = parse_organize()
    gears = parse_working({})
    for g in gears:
        if not g["file"]:
            hit = match_index(g["name"], index_by_name)
            if hit:
                g["id"] = g["id"] or hit["id"]
                g["file"] = hit["file"]
                g["slot"] = g["slot"] or hit["slot"]
        if not g["slot"] and g["id"]:
            g["slot"] = SLOT_BY_PREFIX.get(g["id"][:3], "")
    payload = ("// 自动生成：Gears_Working.md / Gears_Organize.md / gear 目录导出，勿手改\n"
               "let GEAR_INDEX = " + json.dumps(index, ensure_ascii=False, separators=(",", ":")) + ";\n"
               "let GEARS = " + json.dumps(gears, ensure_ascii=False, separators=(",", ":")) + ";\n"
               "let DONE = " + json.dumps(done, ensure_ascii=False, separators=(",", ":")) + ";\n")
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(payload)

    from collections import Counter
    print("GEARS:", len(gears))
    print("  slot:", dict(Counter(g["slot"] for g in gears)))
    print("  drink:", dict(Counter(g["drink"] for g in gears)))
    print("  with image:", sum(1 for g in gears if g["file"]))
    print("  steps total:", sum(len(g["steps"]) for g in gears))
    print("  step types:", dict(Counter(s["t"] for g in gears for s in g["steps"])))
    print("DONE:", len(done))
    print("  slot:", dict(Counter(d["slot"] for d in done)))
    print("  main skills:", dict(Counter(d["main"] for d in done).most_common(6)))
    print("  notes:", dict(Counter(d["note"] for d in done)))
    print("  no image:", [d["name"] for d in done if not d["file"]][:5])
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    sys.exit(main())

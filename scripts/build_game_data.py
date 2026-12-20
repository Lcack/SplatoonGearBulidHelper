# -*- coding: utf-8 -*-
"""
从 data/source 下的解包数据生成 data/game_data.js。

数据来源（全部已复制进项目，不依赖外部路径）：
  source/parameter/1200/misc/params.json                     能力点三值表
  source/parameter/1200/misc/spl__BrandTraitsParam...json     品牌偏好技能
  source/parameter/1200/misc/spl__GearSkillTraitsParam...json 技能部位限制/碎片构成
  source/parameter/1200/misc/spl__DamageRateInfoConfig...json 对物伤害倍率表
  source/parameter/1200/weapon/*.json                        武器参数
  source/mush/1200/WeaponInfo{Main,Sub,Special}.json         武器索引
  source/mush/1200/GearInfo{Head,Clothes,Shoes}.json         装备索引（含品牌）
  source/language/CNzh.json                                  中文名

运行：
  python scripts/build_game_data.py
"""
import argparse
from pathlib import Path
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "data", "source")
OUT = os.path.join(HERE, "..", "data", "game_data.js")

VERSION = "12.0"


def load(*parts):
    p = os.path.join(SRC, *parts)
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def pairs_to_dict(entries):
    """语言表是 [[key, value], ...] 形式。"""
    if isinstance(entries, dict):
        return entries
    return {k: v for k, v in entries}


def param_file_for(row_id):
    """WeaponInfoMain 的 __RowId -> 参数文件名（不含扩展名）。
    同名多 kit 共用一套参数，_O/_H/_Oct/_Msn/_Sdodr/_AMB/纯数字 段逐个剥离再试。
    """
    parts = [p for p in row_id.split("_")]
    while parts:
        cand = build_param_name(parts)
        if os.path.exists(os.path.join(SRC, "parameter", "1200", "weapon",
                                       cand + ".game__GameParameterTable.json")):
            return cand
        parts = parts[:-1]
    return None


def build_param_name(parts):
    parts = [p for p in parts if not re.fullmatch(r"\d+", p)]
    suffix = ""
    if parts and parts[-1].lower() == "coop":
        suffix = "_Coop"
        parts = parts[:-1]
    return "Weapon" + "".join(p[:1].upper() + p[1:] for p in parts) + suffix


def strip_params(node):
    """去掉 $type / 空值和嵌套的 $parent，只留数值与数组。"""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k == "$type" or k == "$parent":
                continue
            sv = strip_params(v)
            if sv is None or sv == {} or sv == []:
                continue
            out[k] = sv
        return out
    if isinstance(node, list):
        out = [strip_params(v) for v in node]
        return [v for v in out if v not in (None, {}, [])]
    return node


def extract_rewards(root):
    """提取额外奖励表。只保留与装备有关的记录。"""
    root = Path(root)
    mush = root / "data/mush/1200"
    params = root / "data/parameter/1200"
    rewards = {}

    def records(path):
        return json.loads(path.read_text(encoding="utf-8-sig"))

    def items(obj):
        return sorted(set(re.findall(r"(?:Hed|Clt|Shs)_[A-Za-z0-9]+", str(obj))))

    def add(row, method, value):
        rewards.setdefault(row, {}).setdefault(method, []).append(value)

    for path in sorted((params / "catalog/Book").glob("Ctl_Season*.json")):
        season = int(re.search(r"Season([0-9]+)", path.name)[1])
        for level, item in enumerate(records(path)["ItemArray"], 1):
            for row in items(item.get("GearInfo")):
                add(row, "catalog", [season, level])
    for amiibo in records(mush / "AmiiboData.json"):
        for row in items([v for k, v in amiibo.items() if k.startswith("Reward")]):
            add(row, "amiibo", amiibo["__RowId"].split("_", 1)[1])
    for gift in records(mush / "LaunchRewardData.json"):
        if "Reward_News_" in gift["__RowId"]:
            for row in items(gift["Reward"]):
                add(row, "news", gift["Id"])
    for row in items(records(root / "sr_gear.json")):
        add(row, "salmon", True)
    for row in items(records(params / "misc/spl__MissionRewardTable.spl__MissionRewardTable.json")):
        add(row, "hero", True)
    return rewards


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rewards-from", help="本地 splat3-main 根目录，用于更新装备奖励索引")
    args = parser.parse_args()
    reward_path = Path(HERE) / "gear_rewards.json"
    if args.rewards_from:
        rewards = extract_rewards(args.rewards_from)
        if not any("catalog" in r for r in rewards.values()):
            raise ValueError("未找到目录奖励表")
        reward_path.write_text(json.dumps(rewards, sort_keys=True, separators=(",", ":")), encoding="utf8")
    rewards = json.loads(reward_path.read_text(encoding="utf8"))
    lang = load("language", "CNzh.json")
    name_main = pairs_to_dict(lang["CommonMsg/Weapon/WeaponName_Main"])
    name_sub = pairs_to_dict(lang["CommonMsg/Weapon/WeaponName_Sub"])
    name_special = pairs_to_dict(lang["CommonMsg/Weapon/WeaponName_Special"])
    # 不同部位共用短编号，如 AMB000。保留部位，避免鞋名覆盖衣服和头饰。
    name_gear = {part.lower(): pairs_to_dict(lang["CommonMsg/Gear/GearName_" + part])
                 for part in ("Head", "Clothes", "Shoes")}
    name_brand = pairs_to_dict(lang["CommonMsg/Gear/GearBrandName"])
    name_skill = pairs_to_dict(lang["CommonMsg/Gear/GearPowerName"])
    name_type = pairs_to_dict(lang["CommonMsg/Weapon/WeaponTypeName"])

    def asset_stem(path):
        """Work/Gyml/Bomb_Suction.spl__WeaponInfoSub.gyml -> Bomb_Suction"""
        if not path:
            return None
        return os.path.basename(path).split(".", 1)[0]

    # ---------- 品牌 ----------
    brand_src = load("parameter", "1200", "misc",
                     "spl__BrandTraitsParam.spl__BrandTraitsParam.json")
    brands = {}
    for bid, t in brand_src["Traits"].items():
        usual = t["UsualGearSkill"]
        unusual = t["UnusualGearSkill"]
        if usual == "None":
            usual = None
        if unusual == "None":
            unusual = None
        brands[bid] = {
            "usual": usual,
            "unusual": unusual,
            "name": name_brand.get(bid, bid),
        }
    weights = {
        "usual": brand_src["SkillEasilyToGetParam"][2],
        "normal": brand_src["SkillEasilyToGetParam"][1],
        "unusual": brand_src["SkillEasilyToGetParam"][0],
    }

    # ---------- 技能图标（assets/skills 下的实际文件名） ----------
    skill_dir = os.path.join(HERE, "..", "assets", "skills")
    icons = {}
    if os.path.isdir(skill_dir):
        for fn in os.listdir(skill_dir):
            if not fn.lower().endswith(".png"):
                continue
            stem = fn[:-4]
            sid = stem.split(" ", 1)[0]
            rest = stem[len(sid):].strip()
            parts = rest.split(" ")
            short = parts[-1] if len(parts) >= 2 else rest
            icons[sid] = {"file": fn, "cn": rest, "short": short}

    # ---------- 技能 ----------
    traits = load("parameter", "1200", "misc",
                  "spl__GearSkillTraitsParam.spl__GearSkillTraitsParam.json")["Traits"]
    skills = {}
    for sid, t in traits.items():
        if sid == "None":
            continue
        icon = icons.get(sid)
        # name 用游戏内中文名（与 SplatNet JSON 一致，便于反查），short 用图标简称
        game_name = name_skill.get(sid, sid)
        skills[sid] = {
            "name": game_name,
            "full": (icon["cn"] if icon else game_name),
            "short": (icon["short"] if icon else game_name),
            "file": icon["file"] if icon else None,
            "slotLimit": t.get("KindLimit", "None"),
            "chips": t.get("ConsistsOfChip", []),
        }

    # 轮盘顺序：社区逆向所得的游戏内部技能枚举顺序（14 种可堆叠技能），
    # 已用已知测试向量校验；品牌偏好用官方 BrandTraitsParam 覆盖。
    wheel = [
        "MainInk_Save", "SubInk_Save", "InkRecovery_Up", "HumanMove_Up",
        "SquidMove_Up", "SpecialIncrease_Up", "RespawnSpecialGauge_Save",
        "SpecialSpec_Up", "RespawnTime_Save", "JumpTime_Save", "SubSpec_Up",
        "OpInkEffect_Reduction", "SubEffect_Reduction", "Action_Up",
    ]
    for s in wheel:
        assert s in skills, s

    # 主槽专属技能（不在轮盘内）
    main_only = [s for s in skills if s not in wheel]

    # ---------- 能力三值表 ----------
    ability_values = load("parameter", "1200", "misc", "params.json")

    # ---------- 武器 ----------
    wmain = load("mush", "1200", "WeaponInfoMain.json")
    wsub = load("mush", "1200", "WeaponInfoSub.json")
    wspecial = load("mush", "1200", "WeaponInfoSpecial.json")
    sub_by_id = {w["Id"]: w for w in wsub}
    special_by_id = {w["Id"]: w for w in wspecial}

    weapons = []
    base_params = {}
    missing = []
    for w in wmain:
        if w.get("Type") != "Versus":
            continue
        row = w["__RowId"]
        pf = param_file_for(row)
        base_id = re.sub(r"_\d+$", "", row)
        params = None
        if pf:
            if pf not in base_params:
                raw = load("parameter", "1200", "weapon",
                           pf + ".game__GameParameterTable.json")
                base_params[pf] = strip_params(raw.get("GameParameters", {}))
            params = pf
        else:
            missing.append(row)

        sub_id = asset_stem(w.get("SubWeapon"))
        sp_id = asset_stem(w.get("SpecialWeapon"))
        sub = sub_by_id.get(sub_id)
        sp = special_by_id.get(sp_id)
        cat = row.split("_", 1)[0]
        weapons.append({
            "id": w["Id"],
            "row": row,
            "base": base_id,
            "name": name_main.get(row, row),
            "cat": cat,
            "type": name_type.get(cat, cat),
            "sub": {"key": sub_id, "name": name_sub.get(sub_id, sub_id or "")},
            "special": {"key": sp_id, "name": name_special.get(sp_id, sp_id or "")},
            "specialPoint": w.get("SpecialPoint"),
            "damageRow": w.get("DefaultDamageRateInfoRow"),
            "paramKey": params,
        })

    # 只保留被引用到的参数表
    used_params = {w["paramKey"] for w in weapons if w["paramKey"]}

    # ---------- 副武器 / 大招参数 ----------
    def minor_params(entries, key_name):
        out = {}
        for e in entries:
            row = e.get("__RowId")
            if not row:
                continue
            cand = "Weapon" + row.replace("_", "")
            path = os.path.join(SRC, "parameter", "1200", "weapon",
                                cand + ".game__GameParameterTable.json")
            if not os.path.exists(path):
                out[row] = None
                continue
            raw = load("parameter", "1200", "weapon",
                       cand + ".game__GameParameterTable.json")
            out[row] = strip_params(raw.get("GameParameters", {}))
        return out

    sub_params = minor_params(wsub, "sub")
    special_params = minor_params(wspecial, "special")

    # ---------- 对物倍率 ----------
    cell = load("parameter", "1200", "misc",
                "spl__DamageRateInfoConfig.pp__CombinationDataTableData.json")["CellList"]
    KEEP_COLS = {
        "BlowerInhale", "Bomb_TorpedoBullet", "BulletPogo", "BulletShelterCanopyFocus",
        "BulletShelterCanopyFocus_Launched", "BulletUmbrellaCanopyCompact",
        "BulletUmbrellaCanopyNormal", "BulletUmbrellaCanopyNormal_Launched",
        "BulletUmbrellaCanopyWide", "BulletUmbrellaCanopyWide_Launched", "Chariot",
        "Decoy", "Gachihoko_Barrier", "GreatBarrier_Barrier", "GreatBarrier_WeakPoint",
        "NiceBall_Armor", "ShockSonar", "Sponge_Versus", "Wsb_Flag", "Wsb_Shield",
        "Wsb_Sprinkler",
    }
    rates = {}
    for key, c in cell.items():
        col = c["ColumnKey"]
        if col not in KEEP_COLS:
            continue
        r = c.get("DamageRate")
        if r is None or r == 1.0:
            continue
        rates.setdefault(c["RowKey"], {})[col] = r

    # ---------- 装备 ----------
    gear = {}
    for slot, fn in (("head", "GearInfoHead.json"),
                     ("clothes", "GearInfoClothes.json"),
                     ("shoes", "GearInfoShoes.json")):
        for g in load("mush", "1200", fn):
            row = g["__RowId"]
            short = row.split("_", 1)[1] if "_" in row else row
            gear[row] = {
                "brand": g.get("Brand"),
                "slot": slot,
                "mainSkill": g.get("Skill"),
                "name": name_gear[slot].get(short, row),
                "id": g["Id"],
                "source": g["HowToGet"],
            }

            gear[row].update(rewards.get(row, {}))
            if g["HowToGet"] == "Shop":
                gear[row]["price"] = g["Price"]
            elif g["HowToGet"] == "Uroko":
                gear[row]["scales"] = [g["UrokoPrice"][metal + "UrokoNum"]
                                       for metal in ("Bronze", "Silver", "Gold")]

    data = {
        "version": VERSION,
        "weights": weights,
        "wheel": wheel,
        "mainOnlySkills": main_only,
        "brands": brands,
        "skills": skills,
        "abilityValues": ability_values,
        "weapons": weapons,
        "weaponParams": {k: base_params[k] for k in used_params if k in base_params},
        "subParams": sub_params,
        "specialParams": special_params,
        "gear": gear,
        "objectRates": rates,
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// 由 scripts/build_game_data.py 从 data/source 生成，勿手改\n")
        f.write("// 数据版本：Splatoon 3 " + VERSION + "\n")
        f.write("const GAME_DATA = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
        f.write("if (typeof window !== 'undefined') window.GAME_DATA = GAME_DATA;\n")

    print("version", VERSION)
    print("weapons", len(weapons), "paramTables", len(data["weaponParams"]))
    print("missingParams", len(missing), missing[:8])
    print("gear", len(gear), "brands", len(brands), "skills", len(skills))
    print("objectRateRows", len(rates))
    print("out", os.path.abspath(OUT), round(os.path.getsize(OUT) / 1024 / 1024, 2), "MB")


if __name__ == "__main__":
    main()

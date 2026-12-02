"""Scan Guopin's public job directory and the board's enrolled employers."""

import json
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.parse import parse_qs, urlsplit


API = "https://gp-api.iguopin.com/api/jobs/v1/"
SITE = "https://www.iguopin.com"
PAGE = 50
GROUP = 8
SIX_HOURS = 21600
ONE_DAY = 86400
CST = timezone(timedelta(hours=8))
PROVINCES = dict(zip(
    "11 12 13 14 15 21 22 23 31 32 33 34 35 36 37 41 42 43 44 45 46 50 51 52 53 54 61 62 63 64 65 71 81 82".split(),
    "北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆 台湾 香港 澳门".split(),
))


def site_id(url, paths):
    parts = urlsplit(url or "")
    if parts.hostname in {"www.iguopin.com", "iguopin.com"} and parts.path.rstrip("/") in paths:
        value = parse_qs(parts.query).get("id", [""])[0]
        if re.fullmatch(r"[0-9]{1,30}", value):
            return value
    return None


def plain(value):
    return unescape(re.sub(r"<[^>]*>", "", str(value or ""))).strip()


def moment(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
        return (parsed if parsed.tzinfo else parsed.replace(tzinfo=CST)).astimezone(CST)
    except (TypeError, ValueError) as error:
        raise ValueError("国聘报名日期格式变化") from error


class GuopinScan:
    def __init__(self, ctx):
        self.ctx = ctx
        self.now = ctx["now"]
        self.epoch = int(self.now.timestamp())
        self.state = ctx["state"].setdefault("guopin", {})
        self.missing = self.state.setdefault("missing", {})
        self.companies = {}
        self.owners = defaultdict(set)
        for notice in ctx["notices"]:
            for field in ("url", "ownershipSource"):
                cid = site_id(notice.get(field), {"/company", "/company/jobs"})
                if cid and notice.get("company"):
                    self.companies.setdefault(cid, notice["company"])
                    self.owners[notice["company"]].add(cid)
        self.roles = {}
        self.members = defaultdict(set)
        for role in ctx["roles"]:
            jid = site_id(role.get("source"), {"/job/detail"})
            if jid:
                self.roles[jid] = role
                owners = self.owners.get(role.get("company"), set())
                cid = role.get("sourceCompanyId") or (next(iter(owners)) if len(owners) == 1 else None)
                if cid:
                    self.members[cid].add(jid)

    def request(self, path, data=None):
        body = self.ctx["request"](API + path, data, {"Referer": SITE + "/"})
        reply = json.loads(body)
        if not isinstance(reply, dict):
            raise ValueError("国聘未返回对象")
        return reply

    def page(self, path, page, **filters):
        reply = self.request(path, {"page": page, "page_size": PAGE, **filters})
        data = reply.get("data") or {}
        rows, total = data.get("list"), data.get("total")
        if (reply.get("code") != 200 or data.get("page") != page or data.get("page_size") != PAGE
                or not isinstance(rows, list) or not isinstance(total, int) or total < 0
                or len(rows) > PAGE):
            raise ValueError("国聘列表结构或页码异常")
        for row in rows:
            if (not isinstance(row, dict) or not re.fullmatch(r"[0-9]{1,30}", str(row.get("job_id")))
                    or not re.fullmatch(r"[0-9]{1,30}", str(row.get("company_id")))
                    or not row.get("job_name") or row.get("status") not in (1, 2)
                    or row.get("hide") not in (0, 1)):
                raise ValueError("国聘列表出现未知岗位结构或状态")
        return rows, total

    def observe(self, raw):
        jid, cid = str(raw["job_id"]), str(raw["company_id"])
        old = self.roles.get(jid)
        if not old and cid not in self.companies:
            return
        status, hide = raw.get("status"), raw.get("hide")
        if status not in (1, 2) or hide not in (0, 1) or not raw.get("job_name"):
            raise ValueError("国聘详情缺少可识别的岗位状态")
        # The site's own application button shows 报名结束 for status=2.
        # hide=1 is a preview page which does not accept applications.
        closed = status == 2 or hide == 1
        start, end = moment(raw.get("start_time")), moment(raw.get("end_time"))
        if not old and (closed or (end and end <= self.now)):
            return
        if start and end and start > end:
            raise ValueError("国聘开放时间晚于截止时间")
        source = f"{SITE}/job/detail?id={jid}"
        row = {"company": old["company"] if old else self.companies[cid],
               "source": old["source"] if old else source, "sourceCompanyId": cid,
               "title": plain(raw["job_name"]), "sourceStatus": "closed" if closed else "open",
               "verifiedAt": self.now.astimezone(CST).date().isoformat()}
        if not old or not old.get("code"):
            row["code"] = jid
        if start:
            row["opens"] = start.strftime("%Y-%m-%d %H:%M:%S")
        if end:
            row.update(deadline=end.date().isoformat(), deadlineAt=end.isoformat(), time=end.strftime("%H:%M"))
        if not old:
            kind = plain(raw.get("recruitment_type_cn")) or "公开招聘"
            row.update(batch="国聘 · " + kind, sourceLabel="国聘 · 用人单位职位详情")
        for key, field in (("unit", "department_cn"), ("kind", "recruitment_type_cn"),
                           ("education", "education_cn")):
            if raw.get(field):
                row[key] = plain(raw[field])
        if not old and not row.get("unit"):
            row["unit"] = row["company"]
        if raw.get("major_cn"):
            row["major"] = "、".join(plain(m) for m in raw["major_cn"])
        if raw.get("district_list"):
            districts = raw["district_list"]
            locations = [plain(d["area_cn"]) for d in districts if d.get("area_cn")]
            provinces = [PROVINCES.get(str(d.get("province", ""))[:2]) for d in districts]
            if locations:
                row["location"] = "、".join(dict.fromkeys(locations))
            if any(provinces):
                row["workProvinces"] = list(dict.fromkeys(p for p in provinces if p))
        if raw.get("amount", 0) > 0:
            row["count"] = raw["amount"]
        if not old and raw.get("contents"):
            row["requirements"] = plain(raw["contents"])
        if not old or any(old.get(k) != v for k, v in row.items()):
            self.ctx["emit"](row)
            self.roles[jid] = {**(old or {}), **row}
        self.members[cid].add(jid)
        self.missing.pop(jid, None)

    def latest(self, budget):
        state = self.state.setdefault("latest", {})
        if self.epoch < state.get("next", 0):
            return 0
        # A multi-page scan resumed after a whole publication window must see the new top first.
        if state.get("page", 1) > 1 and self.epoch - state.get("started", 0) >= SIX_HOURS:
            state.update(page=1, overlap=False)
            state.pop("head", None)
        for index in range(budget):
            page = state.get("page", 1)
            if page == 1:
                state["started"] = self.epoch
            rows, total = self.page("list", page, order=[{"field": "create_time", "sort": "desc"}])
            ids = [str(r["job_id"]) for r in rows]
            for row in rows:
                self.observe(row)
            if page == 1:
                state["head"] = ids
            # One additional page past the preceding run's anchor absorbs shifts.
            if state.get("overlap") or not rows or page * PAGE >= total or page >= 20:
                state["windowExhausted"] = bool(state.get("anchor") and not state.get("overlap")
                                                and not set(ids).intersection(state["anchor"]))
                window = self.now.replace(hour=self.now.hour // 6 * 6, minute=20, second=0, microsecond=0)
                if window > self.now:
                    window -= timedelta(hours=6)
                state.update(anchor=state.pop("head", []), page=1, next=int(window.timestamp()) + SIX_HOURS)
                state.pop("overlap", None)
                return index + 1
            state["overlap"] = bool(set(ids).intersection(state.get("anchor", [])))
            state["page"] = page + 1
        return budget

    def complete_group(self, group, seen):
        for cid in group:
            members = self.members[cid]
            active = {jid for jid in members if self.roles[jid].get("sourceStatus") != "closed"
                      and (not self.roles[jid].get("deadline") or self.roles[jid]["deadline"] >= self.now.date().isoformat())}
            absent = active.difference(seen)
            guarded = not members.intersection(seen) or len(absent) > 0.2 * len(active)
            for jid in sorted(absent):
                prior = self.missing.setdefault(jid, {"first": self.epoch})
                if (not guarded and self.roles[jid].get("sourceCompanyId") == cid
                        and self.epoch - prior["first"] >= SIX_HOURS and prior.get("notFound", 0) >= prior["first"]):
                    old = self.roles[jid]
                    change = {"source": old["source"], "company": old["company"], "sourceStatus": "closed"}
                    self.ctx["emit"](change)
                    self.roles[jid] = {**old, **change}
                    self.missing.pop(jid)
                else:
                    prior.setdefault("due", self.epoch)

    def company_page(self):
        ids = sorted(self.companies)
        if not ids:
            return False
        state = self.state.setdefault("directory", {})
        group = state.get("group")
        if not group:
            offset = state.get("offset", 0) % len(ids)
            if not offset and self.epoch < state.get("next", 0):
                return False
            group = ids[offset:offset + GROUP]
            state.update(group=group, page=1, seen=[], coherent=True, started=self.epoch)
        page = state["page"]
        rows, total = self.page("home-job", page, company_id=group)
        if any(str(row["company_id"]) not in group for row in rows):
            raise ValueError("国聘单位筛选结果越界")
        previous = set(state["seen"])
        seen = previous.union(str(r["job_id"]) for r in rows)
        expected = min(PAGE, max(0, total - PAGE * (page - 1)))
        coherent = (state["coherent"] and total == state.get("total", total)
                    and len(seen) == len(previous) + len(rows) and len(rows) == expected)
        for row in rows:
            self.observe(row)
        if page * PAGE >= total or not rows or page >= 20:
            # A capped, interrupted/old or shifting list can discover records but
            # cannot establish their absence.
            if coherent and len(seen) == total and total < 1000 and self.epoch - state["started"] < SIX_HOURS:
                self.complete_group(group, seen)
            offset = state.get("offset", 0) + len(group)
            state.clear()
            state["offset"] = offset if offset < len(ids) else 0
            if not state["offset"]:
                state["next"] = self.epoch + ONE_DAY
        else:
            state.update(page=page + 1, total=total, seen=sorted(seen), coherent=coherent)
        return True

    def detail(self, jid):
        reply = self.request("info?id=" + jid)
        if reply.get("code") == 2001 and "不存在" in str(reply.get("msg", "")):
            # A missing detail can corroborate repeated complete inventories.
            # It cannot, on its own, remove a role.
            if jid in self.missing:
                self.missing[jid].update(notFound=self.epoch, due=self.epoch + SIX_HOURS)
            return
        row = reply.get("data") or {}
        if (reply.get("code") != 200 or str(row.get("job_id")) != jid
                or not re.fullmatch(r"[0-9]{1,30}", str(row.get("company_id")))):
            raise ValueError("国聘详情结构或岗位标识异常")
        self.observe(row)

    def run(self):
        budget = max(0, self.ctx["budget"])
        if not budget:
            return
        spent = self.latest(max(1, budget // 3))
        remaining = budget - spent
        suspects = sorted((key for key, entry in self.missing.items()
                           if entry.get("due", 0) <= self.epoch and key in self.roles),
                          key=lambda k: (self.missing[k].get("due", 0), k))
        detail_slots = min(remaining, max(1, remaining // 5))
        for jid in suspects[:detail_slots]:
            self.detail(jid)
            remaining -= 1
            detail_slots -= 1
        # Roles imported under umbrella employers may lack a company directory.
        orphan_ids = sorted(j for j, row in self.roles.items()
                            if row.get("sourceCompanyId") not in self.companies
                            and not self.owners.get(row["company"]))
        if orphan_ids and detail_slots and self.epoch >= self.state.get("orphanNext", 0):
            index = self.state.get("orphanCursor", 0) % len(orphan_ids)
            for jid in orphan_ids[index:index + detail_slots]:
                self.detail(jid)
                remaining -= 1
                index += 1
                self.state["orphanCursor"] = index % len(orphan_ids)
            if index >= len(orphan_ids):
                self.state["orphanNext"] = self.epoch + SIX_HOURS
        for _ in range(remaining):
            if not self.company_page():
                break


def scan(context):
    GuopinScan(context).run()

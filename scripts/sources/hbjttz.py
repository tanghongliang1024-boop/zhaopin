"""Read the public position tables on the Hubei Communications Investment recruitment site."""

import re
from html.parser import HTMLParser
from urllib.parse import parse_qs, urljoin, urlsplit


ORIGIN = "https://zp.hbjttz.com"
CHANNELS = {"shzp": ("社会招聘", "societyPosition"), "xyzp": ("校园招聘", "zp_step_end")}


class PositionTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_table = False
        self.row = None
        self.cell = None
        self.rows = []
        self.headers = []
        self.pages = set()
        self.source = ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "table" and "table-box03" in attrs.get("class", "").split():
            self.in_table = True
        if tag == "a":
            url = urlsplit(urljoin(ORIGIN, attrs.get("href", "")))
            if url.scheme != "https" or url.netloc != "zp.hbjttz.com":
                return
            if self.in_table and self.row is not None:
                if re.fullmatch(r"/(?:societyPosition|zp_step_end)/\d+\.html", url.path):
                    self.source = ORIGIN + url.path
            elif url.path == "/positionAllList.html":
                query = parse_qs(url.query)
                page = query.get("p", [""])[0]
                if page.isascii() and page.isdigit():
                    self.pages.add((query.get("cId", [""])[0], int(page)))
        if not self.in_table:
            return
        if tag == "tr":
            self.row, self.source = [], ""
        elif tag in ("th", "td") and self.row is not None:
            self.cell = []

    def handle_data(self, text):
        if self.cell is not None:
            self.cell.append(text)

    def handle_endtag(self, tag):
        if not self.in_table:
            return
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.source:
                self.rows.append((self.source, self.row))
            elif "职位名称" in self.row:
                self.headers = self.row
            self.row = None
        elif tag == "table":
            self.in_table = False


def scan(ctx):
    """Refresh both first pages, then rotate older pages across the remaining budget."""
    request, emit = ctx["request"], ctx["emit"]
    state = ctx["state"]
    companies = {notice["company"] for notice in ctx["notices"]}
    previous = {r["source"]: r for r in ctx["roles"] if r.get("source", "").startswith(ORIGIN + "/")}
    verified = ctx["now"].date().isoformat()
    left = ctx["budget"]
    cursors = state.setdefault("pages", {})
    last_page = {}
    seen = set()
    order = list(CHANNELS)
    if state.get("first") == "xyzp":
        order.reverse()
    for first_pass in (True, False):
        while left:
            progressed = False
            for channel in order:
                page = 1 if first_pass else max(2, int(cursors.get(channel, 2)))
                if left <= 0 or (channel, page) in seen:
                    continue
                if not first_pass and page > last_page[channel]:
                    cursors[channel] = 2
                    continue
                left -= 1
                seen.add((channel, page))
                address = f"{ORIGIN}/positionAllList.html?cId={channel}&p={page}"
                parser = PositionTable()
                parser.feed(request(address).decode("utf-8-sig"))
                parser.close()
                if not {"成员公司", "职位名称", "工作地点", "发布时间", "招聘状态"}.issubset(parser.headers):
                    raise ValueError(f"湖北交投岗位表字段无法核验：{channel} 第 {page} 页")
                total = max((p for c, p in parser.pages if c == channel), default=1)
                last_page[channel] = total
                for source, cells in parser.rows:
                    if len(cells) != len(parser.headers):
                        raise ValueError("湖北交投岗位列表行与表头不匹配")
                    fields = dict(zip(parser.headers, cells))
                    company, title, status = (fields[k] for k in ("成员公司", "职位名称", "招聘状态"))
                    kind, detail_path = CHANNELS[channel]
                    if company not in companies or not title or f"/{detail_path}/" not in source:
                        continue
                    old = previous.get(source)
                    if status not in ("招聘中", "已结束") or (status == "已结束" and not old):
                        continue
                    if old and (old["company"] != company or old["title"] != title):
                        continue
                    row = dict(old) if old else {
                        "company": company, "unit": company, "title": title, "location": fields["工作地点"],
                        "batch": f"湖北交投集团{fields['发布时间']}发布的{kind}", "kind": kind,
                        "published": fields["发布时间"], "source": source, "sourceLabel": "湖北交投集团招聘平台",
                        "code": source.rsplit("/", 1)[1].split(".")[0],
                    }
                    row.update(verifiedAt=verified, sourceStatus="closed" if status == "已结束" else "open")
                    emit(row)
                if not first_pass:
                    cursors[channel] = page + 1 if page < total else 2
                state["first"] = "xyzp" if channel == "shzp" else "shzp"
                progressed = True
            if first_pass or not progressed:
                break

"use strict";
var GaojiuSimulation = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/modules/admissions/web/recommendations.ts
  var recommendations_exports = {};
  __export(recommendations_exports, {
    audit: () => audit,
    duplicate: () => duplicate,
    grouped: () => grouped,
    mountRecommendations: () => mountRecommendations,
    recommend: () => recommend,
    subjectError: () => subjectError
  });

  // src/modules/admissions/domain/simulation.ts
  function grouped(province, track) {
    return ["\u6E56\u5357", "\u6E56\u5317", "\u6C5F\u897F"].includes(province) && track === "\u65B0\u9AD8\u8003\u9009\u79D1";
  }
  function subjectError(province, track, subjects) {
    if (!grouped(province, track)) return "";
    const first = subjects.filter((s) => s === "\u7269\u7406" || s === "\u5386\u53F2");
    const rest = new Set(subjects.filter((s) => ["\u5316\u5B66", "\u751F\u7269", "\u601D\u60F3\u653F\u6CBB", "\u5730\u7406"].includes(s)));
    if (first.length !== 1) return "\u9996\u9009\u79D1\u76EE\u8BF7\u5728\u7269\u7406\u548C\u5386\u53F2\u4E2D\u9009\u62E9 1 \u95E8";
    return rest.size === 2 && subjects.length === 3 ? "" : "\u518D\u9009\u79D1\u76EE\u8BF7\u9009\u62E9 2 \u95E8";
  }
  function duplicate(list, next) {
    return list.some((item) => (!next.id || item.id !== next.id) && item.schoolId === next.schoolId && (item.majorId || "") === (next.majorId || "") && (item.groupCode || "").trim() === (next.groupCode || "").trim());
  }
  function audit(list) {
    return {
      schools: new Set(list.map((item) => item.schoolId)).size,
      majorsPending: list.filter((item) => !item.majorId).length,
      groupsPending: list.filter((item) => !item.groupCode?.trim()).length
    };
  }
  function matches(requirement, subjects) {
    if (["\u4E0D\u63D0\u79D1\u76EE\u8981\u6C42", "\u4E0D\u9650\u9009\u8003", "\u4E0D\u9650", "\u4E0D\u9700\u8981\u9009\u8003\u79D1\u76EE"].includes(requirement)) return true;
    const names = requirement.replace(/[(](?:2门科目考生均须选考方可报考|1门科目考生必须选考方可报考)[)]$/, "").split(/[+,]/).map((name) => name === "\u653F\u6CBB" ? "\u601D\u60F3\u653F\u6CBB" : name);
    return names.every((name) => subjects.includes(name));
  }
  function groupLine(plan, rows) {
    if (!plan.groupCode) return;
    const found = rows.filter((row) => {
      if (row.schoolName !== plan.schoolName || row.level !== "group") return false;
      if (plan.province === "\u6E56\u5357") return row.batch === "\u672C\u79D1\u6279" && row.round === "\u7B2C\u4E00\u6B21\u6295\u6863" && row.groupCode === plan.groupCode;
      return plan.province === "\u6E56\u5317" && row.batch === "\u672C\u79D1\u666E\u901A\u6279" && row.round === "\u5E73\u884C\u5FD7\u613F" && !!row.schoolCode && row.groupCode === row.schoolCode + plan.groupCode;
    });
    const only = found.length === 1 ? found[0] : void 0;
    return only && Number.isInteger(only.minScore) && Number(only.minScore) > 0 && Number(only.minScore) <= 750 ? only : void 0;
  }
  function recommend(p, rows) {
    const valid = grouped(p.province, p.track) && Array.isArray(p.subjects) && !subjectError(p.province, p.track, p.subjects);
    const category = valid ? p.subjects.includes("\u7269\u7406") ? "\u7269\u7406\u7C7B" : "\u5386\u53F2\u7C7B" : "";
    const scoped = rows.filter((row2) => valid && row2.province === p.province && String(row2.year) === p.year && row2.category === category);
    const scoreInput = p.score ? Number(p.score) : null;
    const rankInput = p.rank ? Number(p.rank) : null;
    const ranks = scoped.filter((r) => r.type === "rank" && r.batch === "\u666E\u901A\u9AD8\u8003" && !r.isRange && !r.scoreLabel && Number.isInteger(r.score) && Number.isInteger(r.count) && Number.isInteger(r.cumulative) && r.count > 0 && r.cumulative >= r.count && (scoreInput !== null ? r.score === scoreInput : rankInput !== null && rankInput <= r.cumulative && rankInput > r.cumulative - r.count));
    const row = ranks.length === 1 ? ranks[0] : void 0;
    const range = row ? [row.cumulative - row.count + 1, row.cumulative] : null;
    const conflict = rankInput !== null && (!range || rankInput < range[0] || rankInput > range[1]);
    const score = conflict ? null : scoreInput ?? row?.score ?? null;
    const lines = scoped.filter((r) => r.type === "admission");
    const items = scoped.filter((r) => r.type === "plan" && r.level === "major" && r.schoolName && r.majorName && r.admissionType === "\u666E\u901A\u7C7B" && ["\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09", "\u672C\u79D1\u666E\u901A\u6279", "\u672C\u79D1\u6279", "\u672C\u79D1"].includes(r.batch || "") && Number.isInteger(r.planCount) && r.planCount > 0 && matches(r.subjectRequirements || "", p.subjects)).map((plan) => {
      const line = groupLine(plan, lines);
      const delta = line && score !== null && Number.isFinite(score) && score >= 0 && score <= 750 ? score - line.minScore : null;
      const band = delta === null ? "\u5F85\u6838" : delta < -20 ? "\u9AD8\u98CE\u9669" : delta < 0 ? "\u51B2" : delta < 10 ? "\u7A33" : "\u4FDD";
      return { plan, line, delta, band };
    }).sort((a, b) => Math.abs(a.delta ?? Infinity) - Math.abs(b.delta ?? Infinity));
    return { valid, category, score, range, conflict, row, items };
  }

  // src/modules/admissions/web/recommendations.ts
  function uniqueIndex(items) {
    const map = /* @__PURE__ */ new Map();
    for (const item of items) map.set(item.name, map.has(item.name) ? "" : item.id);
    return map;
  }
  function mountRecommendations(host, o) {
    const controller = new AbortController();
    const { signal } = controller;
    const doc = host.ownerDocument;
    function node(tag, label = "", cls = "") {
      const el = doc.createElement(tag);
      el.textContent = label;
      el.className = cls;
      return el;
    }
    function button(text, click) {
      const el = doc.createElement("button");
      el.type = "button";
      el.textContent = text;
      el.addEventListener("click", click);
      return el;
    }
    function show(packet) {
      if (signal.aborted) return;
      const result = recommend(o.profile, packet.records);
      const { items, category, range, score, conflict } = result;
      const schools = uniqueIndex(o.schools);
      const majors = uniqueIndex(o.majors.filter((m) => m.levelLabel === "\u666E\u901A\u672C\u79D1"));
      const sources = new Map(packet.sources.map((s) => [s.id, s]));
      function evidence(f) {
        const source = sources.get(f.sourceId || "");
        const block = node("p", f.sourceLocator || "\u539F\u8868\u4F4D\u7F6E\u5F85\u6838");
        if (source && /^https?:\/\//.test(source.url)) {
          const link = doc.createElement("a");
          link.href = source.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title + " \xB7 ";
          block.prepend(link);
        }
        return block;
      }
      const heading = node("h2", "\u6A21\u62DF\u63A8\u8350 \xB7 " + o.profile.province + " " + o.profile.year + " " + category);
      const info = node("div", "", "rec-score");
      info.append(
        node("strong", score !== null ? score + " \u5206" : "\u5206\u6570\u5F85\u6838"),
        node("span", range ? "\u540C\u5206\u4F4D\u6B21 " + range.join("\u2013") : "\u6682\u65E0\u7CBE\u786E\u540C\u5206\u4F4D\u6B21")
      );
      if (conflict) info.append(node("span", "\u586B\u5199\u4F4D\u6B21\u65E0\u6CD5\u4E0E\u540C\u5E74\u5206\u6570\u8868\u6838\u5BF9\uFF0C\u6682\u505C\u5206\u6863"));
      host.replaceChildren(heading, info);
      if (result.row) host.append(evidence(result.row));
      if (!items.length) {
        host.append(node("p", "\u6682\u65E0\u8BE5\u5E74\u5EA6\u53EF\u6838\u5BF9\u7684\u666E\u901A\u672C\u79D1\u4E13\u4E1A\u8BA1\u5212\u3002\u672A\u6536\u5F55\u4E0D\u4EE3\u8868\u4E0D\u62DB\u751F\uFF0C\u672A\u4F7F\u7528\u5176\u4ED6\u5E74\u4EFD\u66FF\u4EE3\u3002"));
        return;
      }
      const details = node("details");
      details.append(
        node("summary", "\u5982\u4F55\u5206\u6863 \xB7 \u540C\u5E74\u4E13\u4E1A\u7EC4\u6295\u6863\u5206\u5DEE\u6F14\u7EC3"),
        node("p", "\u6A21\u62DF\u5206\u6570\u51CF\u540C\u5E74\u540C\u79D1\u7C7B\u672C\u79D1\u4E13\u4E1A\u7EC4\u6295\u6863\u7EBF\u3002\u4F4E\u4E8E \u221220 \u5206\u4E3A\u9AD8\u98CE\u9669\uFF0C\u221220 \u81F3\u4E0D\u8DB3 0 \u5206\u4E3A\u51B2\uFF0C0 \u81F3\u4E0D\u8DB3 10 \u5206\u4E3A\u7A33\uFF0C10 \u5206\u53CA\u4EE5\u4E0A\u4E3A\u4FDD\u3002\u4EC5\u4E3A\u7EC3\u4E60\u9608\u503C\uFF0C\u4E0D\u4EE3\u8868\u4E13\u4E1A\u5F55\u53D6\u7EBF\u3001\u8D44\u683C\u6216\u5F55\u53D6\u6982\u7387\u3002"),
        node("p", "\u4EC5\u5C55\u793A\u5DF2\u6536\u5F55\u4E14\u80FD\u6838\u5BF9\u9009\u79D1\u7684\u666E\u901A\u7C7B\u672C\u79D1\u8BA1\u5212\u3002\u7F3A\u5C11\u552F\u4E00\u5BF9\u5E94\u7EC4\u7EBF\u6216\u53EF\u7528\u5206\u6570\u65F6\u6807\u4E3A\u5F85\u6838\u3002\u6570\u636E\u7248\u672C " + packet.version)
      );
      host.append(details);
      function asEntry(item) {
        const { plan } = item;
        return {
          schoolId: schools.get(plan.schoolName) || "",
          majorId: majors.get(plan.majorName) || "",
          groupCode: plan.groupCode || "",
          note: [plan.year, plan.category, plan.batch, plan.admissionType, plan.subjectRequirements, plan.sourceLocator].join(" \xB7 ").slice(0, 600)
        };
      }
      if (o.canAdd) {
        let high = 0, unknown = 0;
        for (const entry of o.entries) {
          const found = items.filter((item) => duplicate([entry], asEntry(item)));
          const match = found.length === 1 ? found[0] : void 0;
          if (!match || match.band === "\u5F85\u6838") unknown++;
          else if (match.band === "\u9AD8\u98CE\u9669") high++;
        }
        host.append(node("p", "\u5F53\u524D\u8868 \xB7 \u9AD8\u98CE\u9669 " + high + " \u9879 \xB7 \u65E0\u6CD5\u552F\u4E00\u5206\u6863 " + unknown + " \u9879", "rec-audit"));
      } else host.append(node("p", "\u8BF7\u521B\u5EFA\u6216\u5207\u6362\u5230\u540C\u7701\u540C\u5E74\u7684\u65B9\u6848\u540E\u518D\u52A0\u5165\u3002"));
      let { mode = "\u9662\u6821", band = "\u5168\u90E8", limit = 6 } = o.filters;
      const modes = node("div", "", "rec-tabs"), tabs = node("div", "", "rec-tabs");
      const input = doc.createElement("input");
      input.value = o.filters.query || "";
      input.type = "search";
      input.dataset.recSearch = "";
      const count = node("p", "", "rec-total"), list = node("div");
      count.setAttribute("aria-live", "polite");
      host.append(modes, input, tabs, count, list);
      function draw() {
        Object.assign(o.filters, { mode, band, limit, query: input.value });
        const key = mode === "\u9662\u6821" ? "schoolName" : "majorName";
        const q = input.value.trim().toLowerCase();
        const pool = items.filter((item) => item.plan[key].toLowerCase().includes(q));
        modes.replaceChildren(...["\u9662\u6821", "\u4E13\u4E1A"].map((value) => {
          const b = button("\u6309" + value, () => {
            mode = value;
            input.value = "";
            limit = 6;
            draw();
          });
          b.setAttribute("aria-pressed", String(mode === value));
          return b;
        }));
        input.placeholder = "\u8F93\u5165" + mode + "\u540D\u79F0\u7B5B\u9009";
        input.setAttribute("aria-label", input.placeholder);
        tabs.replaceChildren(...["\u5168\u90E8", "\u51B2", "\u7A33", "\u4FDD", "\u9AD8\u98CE\u9669", "\u5F85\u6838"].map((value) => {
          const n = value === "\u5168\u90E8" ? pool.length : pool.filter((i) => i.band === value).length;
          const b = button(value + " " + n, () => {
            band = value;
            limit = 6;
            draw();
          });
          b.dataset.band = value;
          b.setAttribute("aria-pressed", String(value === band));
          return b;
        }));
        const filtered = pool.filter((i) => band === "\u5168\u90E8" || i.band === band);
        count.textContent = filtered.length ? "\u5171 " + new Set(filtered.map((i) => i.plan.schoolName)).size + " \u6240\u9662\u6821 \xB7 " + filtered.length + " \u6761\u4E13\u4E1A\u8BA1\u5212" : "\u672A\u5339\u914D\uFF0C\u8BF7\u66F4\u6362\u5173\u952E\u8BCD\u6216\u5206\u6863";
        list.replaceChildren();
        for (const item of filtered.slice(0, limit)) {
          const { plan, line, delta } = item;
          const entry = asEntry(item);
          const card = node("article");
          const badge = node("b", item.band);
          badge.dataset.tier = item.band;
          const title = node("h3", mode === "\u9662\u6821" ? plan.schoolName : plan.majorName);
          title.prepend(badge);
          card.append(
            title,
            node("strong", mode === "\u9662\u6821" ? plan.majorName : plan.schoolName),
            node("p", [plan.batch, plan.groupCode ? plan.groupCode + " \u7EC4" : "\u7EC4\u53F7\u5F85\u6838", plan.subjectRequirements, "\u8BA1\u5212 " + plan.planCount + " \u4EBA"].join(" \xB7 ")),
            node("p", line ? "\u7EC4\u6295\u6863\u7EBF " + line.minScore + " \u5206" + (delta === null ? "" : " \xB7 \u5206\u5DEE " + (delta > 0 ? "+" : "") + Number(delta.toFixed(1)) + " \u5206") : "\u672A\u5339\u914D\u552F\u4E00\u4E13\u4E1A\u7EC4\u6295\u6863\u7EBF")
          );
          const proof = node("details");
          proof.append(node("summary", "\u67E5\u770B\u8BA1\u5212\u4E0E\u6765\u6E90"), node("p", plan.text || "\u666E\u901A\u7C7B"), evidence(plan));
          if (line) proof.append(evidence(line));
          card.append(proof);
          if (o.canAdd) {
            const linked = entry.schoolId && entry.majorId;
            const exists = linked && duplicate(o.entries, entry);
            const add = button(!linked ? "\u76EE\u5F55\u672A\u552F\u4E00\u5BF9\u5E94\uFF0C\u8BF7\u624B\u52A8\u6838\u5BF9" : exists ? "\u5DF2\u52A0\u5165" : "\u52A0\u5165\u5FD7\u613F\u8868", () => {
              if (!signal.aborted) o.add(entry);
            });
            add.disabled = !linked || !!exists;
            card.append(add);
          }
          list.append(card);
        }
        if (filtered.length > limit) list.append(button("\u663E\u793A\u66F4\u591A", () => {
          limit += 12;
          draw();
        }));
      }
      input.addEventListener("input", () => {
        limit = 6;
        draw();
      }, { signal });
      draw();
    }
    function load() {
      host.replaceChildren(node("p", "\u6B63\u5728\u6838\u5BF9\u5206\u6570\u4E0E\u62DB\u751F\u8BA1\u5212\u2026"));
      o.load().then(show).catch(() => {
        if (!signal.aborted) host.replaceChildren(node("p", "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u62DB\u751F\u8D44\u6599\uFF0C\u624B\u52A8\u586B\u62A5\u4ECD\u53EF\u4F7F\u7528\u3002"), button("\u91CD\u8BD5", load));
      });
    }
    load();
    return () => controller.abort();
  }
  return __toCommonJS(recommendations_exports);
})();

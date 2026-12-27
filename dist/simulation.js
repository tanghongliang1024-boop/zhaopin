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
    examFacts: () => examFacts,
    filingReferences: () => filingReferences,
    grouped: () => grouped,
    majorHistory: () => majorHistory,
    mountRecommendations: () => mountRecommendations,
    ordinaryPreview: () => ordinaryPreview,
    recommend: () => recommend,
    replacesFirst: () => replacesFirst,
    sameScoreHistory: () => sameScoreHistory,
    schoolGroups: () => schoolGroups,
    secondaryFull: () => secondaryFull,
    shortlist: () => shortlist,
    specialPlans: () => specialPlans,
    subjectError: () => subjectError,
    subjectMode: () => subjectMode
  });

  // src/modules/admissions/domain/hn-trend.ts
  function cooperation(major, years) {
    return {
      school: "\u957F\u6C99\u7406\u5DE5\u5927\u5B66",
      code: "4308",
      type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66",
      subjects: "\u7269\u7406,\u5316\u5B66(2\u95E8\u79D1\u76EE\u8003\u751F\u5747\u987B\u9009\u8003\u65B9\u53EF\u62A5\u8003)",
      majors: [[major + "(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", years[0][1]]],
      years,
      caution: "\u4E09\u5E74\u5747\u4E3A\u7269\u5316\u5FC5\u9009\u7684\u540C\u4E00\u4E2D\u5916\u5408\u4F5C\u4E13\u4E1A\u3002\u8BF7\u53E6\u6838\u5B66\u8D39\u3001\u5916\u8BED\u53CA\u529E\u5B66\u6761\u4EF6\u3002"
    };
  }
  var verified = [
    cooperation("\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316", [["208", 91, 590, 24065], ["207", 94, 582, 24579], ["211", 94, 575, 25681]]),
    cooperation("\u673A\u68B0\u8BBE\u8BA1\u5236\u9020\u53CA\u5176\u81EA\u52A8\u5316", [["209", 90, 557, 46273], ["208", 100, 549, 45644], ["210", 100, 543, 46585]]),
    cooperation("\u571F\u6728\u5DE5\u7A0B", [["210", 79, 485, 122368], ["209", 87, 493, 98756], ["212", 87, 510, 77261]]),
    {
      school: "\u5B81\u590F\u5927\u5B66",
      code: "6402",
      type: "\u666E\u901A\u7C7B",
      subjects: "\u4E0D\u63D0\u79D1\u76EE\u8981\u6C42",
      majors: [["\u5EFA\u7B51\u5B66", 3]],
      years: [["106", 3, 548, 53708], ["106", 3, 549, 45644], ["109", 3, 538, 50562]],
      caution: "\u5EFA\u7B51\u5B66\u6309\u540C\u4E13\u4E1A\u5BF9\u7167\u3002\u6821\u533A\u8868\u8FF0\u6709\u53D8\u5316\uFF0C\u5165\u5B66\u5730\u70B9\u8BF7\u53E6\u6838\u3002"
    },
    {
      school: "\u4E2D\u5357\u5927\u5B66",
      code: "4302",
      type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212",
      subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269",
      majors: [["\u7CBE\u795E\u533B\u5B66", 2], ["\u9EBB\u9189\u5B66", 3], ["\u9884\u9632\u533B\u5B66", 6], ["\u6CD5\u533B\u5B66", 2], ["\u4E34\u5E8A\u836F\u5B66", 2]],
      years: [["319", 15, 610, 14355], ["323", 17, 605, 13804], ["313", 6, 605, 12426]],
      caution: "\u4E13\u9879\u53EA\u4F5C\u53C2\u8003\uFF0C\u4E0D\u5206\u6863\u30022024 \u5E74\u4EC5\u542B\u7CBE\u795E\u533B\u5B66\u3001\u6CD5\u533B\u5B66\u548C\u4E34\u5E8A\u836F\u5B66\uFF0C2025 \u5E74\u8D77\u589E\u52A0\u9EBB\u9189\u5B66\u548C\u9884\u9632\u533B\u5B66\u3002\u5F80\u5E74\u7701\u7EC4\u4E0E\u4E13\u4E1A\u636E\u516C\u5F00\u8F85\u52A9\u8868\u6BD4\u5BF9\uFF0C\u6821\u65B9\u8BA1\u5212\u672A\u540C\u65F6\u5217\u660E\u7EC4\u53F7\u3002"
    }
  ];
  function hunanTrends(scoped, points, myRank, score) {
    const matches2 = /* @__PURE__ */ new Map();
    let special = null;
    if (!scoped.length || !points.length || scoped[0]?.year !== 2026 || scoped[0].province !== "\u6E56\u5357" || scoped[0].category !== "\u7269\u7406\u7C7B")
      return { matches: matches2, special };
    for (const series of verified) {
      const [group, seats, minimum, rank] = series.years[0];
      const local = scoped.filter((x) => x.schoolName === series.school && x.groupCode === group);
      const plans = local.filter((x) => x.type === "plan" && x.level === "major");
      const lines = local.filter((x) => x.type === "admission" && x.level === "group" && x.batch === "\u672C\u79D1\u6279" && x.round === "\u7B2C\u4E00\u6B21\u6295\u6863");
      const only = lines[0];
      const isSpecial = series.type === "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212";
      const suffix = isSpecial ? "(\u56FD\u5BB6\u4E13\u9879)" : series.type === "\u666E\u901A\u7C7B" ? "" : "(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u6216\u56FD\u9645\u9879\u76EE)";
      if (!only || lines.length !== 1 || only.schoolCode !== series.code || only.groupName !== "\u7B2C" + group + "\u7EC4" + suffix || only.minScore !== minimum) continue;
      if (plans.length !== series.majors.length || !series.majors.every(([name, count]) => plans.some((p) => p.majorName === name && p.planCount === count && p.subjectRequirements === series.subjects && p.batch === (isSpecial ? "\u672C\u79D1\u6279" : "\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09") && p.admissionType === series.type))) continue;
      const current = points.filter((p) => p.score === minimum);
      if (current.length !== 1 || current[0]?.cumulative !== rank) continue;
      const rows = [];
      for (const [i, [code, n, value, last]] of series.years.entries()) {
        const band = points.filter((p) => last <= p.cumulative && last > p.cumulative - p.count);
        const equivalent = band[0]?.score;
        if (band.length !== 1 || equivalent === void 0 || points.filter((p) => p.score === equivalent).length !== 1) break;
        rows.push({
          year: 2026 - i,
          group: code,
          seats: n,
          score: value,
          rank: last,
          equivalent,
          rankDelta: myRank === null ? null : last - myRank,
          scoreDelta: score === null ? null : equivalent - score
        });
      }
      if (rows.length !== 3) continue;
      const change = seats - series.years[1][1];
      const ordered = rows.map((r) => r.equivalent).sort((a, b) => a - b);
      const reference = isSpecial ? null : Math.max(minimum, ordered[change < 0 ? 2 : 1]);
      const trend = { rows, reference, change, caution: series.caution, line: only };
      if (isSpecial) special = trend;
      else matches2.set(only, trend);
    }
    return { matches: matches2, special };
  }

  // src/modules/admissions/domain/simulation.ts
  function grouped(province, track) {
    return ["\u6E56\u5357", "\u6E56\u5317", "\u6C5F\u897F"].includes(province) && track === "\u65B0\u9AD8\u8003\u9009\u79D1";
  }
  function subjectError(province, track, subjects) {
    const mode = subjectMode(province, track);
    if (!mode) return "";
    if (mode === "3+3") {
      const allowed = ["\u7269\u7406", "\u5386\u53F2", "\u5316\u5B66", "\u751F\u7269", "\u601D\u60F3\u653F\u6CBB", "\u5730\u7406"];
      if (province === "\u6D59\u6C5F") allowed.push("\u6280\u672F");
      return subjects.length === 3 && new Set(subjects).size === 3 && subjects.every((s) => allowed.includes(s)) ? "" : "\u9009\u8003\u79D1\u76EE\u8BF7\u9009\u62E9 3 \u95E8";
    }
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
    if (requirement === "\u7269\u7406+\u4E0D\u9650" || requirement === "\u5386\u53F2+\u4E0D\u9650") return subjects.includes(requirement.slice(0, 2));
    if (["\u4E0D\u63D0\u79D1\u76EE\u8981\u6C42", "\u4E0D\u9650\u9009\u8003", "\u4E0D\u9650", "\u4E0D\u9700\u8981\u9009\u8003\u79D1\u76EE"].includes(requirement)) return true;
    if (requirement === "\u7269\u5316\u5FC5\u9009" || requirement === "\u7269\u7406,\u5316\u5B66\u5FC5\u9009") return subjects.includes("\u7269\u7406") && subjects.includes("\u5316\u5B66");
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
    if (plan.province === "\u6E56\u5357" && only?.groupName && !["\u7B2C" + plan.groupCode + "\u7EC4", "\u7B2C" + plan.groupCode + "\u7EC4(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u6216\u56FD\u9645\u9879\u76EE)"].includes(only.groupName)) return;
    return only && Number.isInteger(only.minScore) && Number(only.minScore) > 0 && Number(only.minScore) <= 750 ? only : void 0;
  }
  function checkedGroup(plan, lines) {
    if (plan.province !== "\u6E56\u5357" || plan.year !== 2026 || plan.category !== "\u7269\u7406\u7C7B" || !plan.groupSource || !plan.groupLineId || !/^\d{3}$/.test(plan.groupCode || "") || plan.batch && !["\u672C\u79D1", "\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09", "\u672C\u79D1\u6279"].includes(plan.batch)) return;
    const line = groupLine(plan, lines);
    if (!line || line.id !== plan.groupLineId) return;
    const type = plan.admissionType || "";
    const joint = ["\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", "\u672C\u90E8\u4E2D\u5916", "\u4E2D\u5916\u8F66\u8F86(\u5E03\u9C81\u5185\u5C14)", "\u4E2D\u5916\u8F66\u8F86(\u4E09\u4E00\u5723\u5927\u536B)", "\u4E2D\u5916\u6750\u6599", "\u4E2D\u5916\u751F\u7269"].includes(type);
    if (!joint && !["\u666E\u901A\u7C7B", "\u666E\u901A\u7C7B-\u5E38\u89C4\u6279", "\u666E\u901A\u6279", "\u666E\u901A\u7C7B / \u975E\u5B9A\u5411", "\u70DF\u53F0\u7814\u7A76\u9662", "\u8F6F\u4EF6\u5DE5\u7A0B\uFF08NIIT)"].includes(type)) return;
    if (joint !== plan.majorName?.includes("\u4E2D\u5916\u5408\u4F5C\u529E\u5B66")) return;
    if (line.groupName !== "\u7B2C" + plan.groupCode + "\u7EC4" + (joint ? "(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u6216\u56FD\u9645\u9879\u76EE)" : "")) return;
    return plan.batch ? plan : { ...plan, batch: line.batch };
  }
  function eligible(plan, lines, subjects) {
    const type = plan.admissionType || "";
    const raw = plan.subjectRequirements || "";
    if (plan.groupLineId) {
      if (["\u9996\u9009\u7269\u7406\uFF0C\u518D\u9009\u5316\u5B66", "\u7269\u7406,\u5316\u5B66(2\u95E8\u79D1\u76EE\u5747\u987B\u9009\u8003\u65B9\u53EF\u62A5\u8003)"].includes(raw))
        return subjects.includes("\u7269\u7406") && subjects.includes("\u5316\u5B66");
      return matches(raw, subjects);
    }
    const usual = ["\u666E\u901A\u7C7B", "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66"].includes(type);
    if (usual && matches(raw, subjects)) return true;
    if (plan.province !== "\u6E56\u5357" || plan.year !== 2026 || plan.category !== "\u7269\u7406\u7C7B" || !plan.groupSource || !/^\d{3}$/.test(plan.groupCode || "")) return false;
    const ordinary = ["\u666E\u901A\u7C7B / \u975E\u5B9A\u5411", "\u666E\u901A\u7C7B / \u666E\u901A\u7C7B / \u975E\u5B9A\u5411", "\u672C\u79D1\u666E\u901A\u6279", "\u666E\u901A\u672C\u79D1\u6279", "\u666E\u901A\u5F55\u53D6", "\u666E\u672C\u672C\u79D1\u6279", "\u672C\u79D1\u6279"];
    const coop = ["\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u6279", "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u666E\u901A\u4E13\u4E1A"];
    if (usual ? plan.batch !== "\u672C\u79D1" : plan.batch !== "\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09" || !ordinary.includes(type) && !coop.includes(type)) return false;
    const joint = plan.majorName?.includes("\u4E2D\u5916\u5408\u4F5C\u529E\u5B66");
    if ((coop.includes(type) || type === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") && !joint) return false;
    const proof = groupLine(plan, lines);
    if (proof?.groupName !== "\u7B2C" + plan.groupCode + "\u7EC4" + (joint ? "(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\u6216\u56FD\u9645\u9879\u76EE)" : "")) return false;
    if (raw === "\u9996\u9009\u7269\u7406\uFF0C\u518D\u9009\u5316\u5B66") return subjects.includes("\u5316\u5B66");
    if (raw === "\u7269\u7406,\u5316\u5B66,\u751F\u7269(3\u95E8\u79D1\u76EE\u8003\u751F\u5747\u987B\u9009\u8003\u65B9\u53EF\u62A5\u8003)") return subjects.includes("\u5316\u5B66") && subjects.includes("\u751F\u7269");
    return matches(raw, subjects);
  }
  function recommend(p, rows) {
    const valid = grouped(p.province, p.track) && Array.isArray(p.subjects) && !subjectError(p.province, p.track, p.subjects);
    const category = valid ? p.subjects.includes("\u7269\u7406") ? "\u7269\u7406\u7C7B" : "\u5386\u53F2\u7C7B" : "";
    const scoped = rows.filter((row2) => valid && row2.province === p.province && String(row2.year) === p.year && row2.category === category);
    const scoreInput = p.score ? Number(p.score) : null;
    const rankInput = p.rank ? Number(p.rank) : null;
    const points = scoped.filter((r) => r.type === "rank" && r.batch === "\u666E\u901A\u9AD8\u8003" && !r.isRange && !r.scoreLabel && Number.isInteger(r.score) && r.score >= 0 && r.score <= 750 && Number.isInteger(r.count) && Number.isInteger(r.cumulative) && r.count > 0 && r.cumulative >= r.count);
    const ranks = points.filter((r) => scoreInput !== null ? r.score === scoreInput : rankInput !== null && rankInput <= r.cumulative && rankInput > r.cumulative - r.count);
    const row = ranks.length === 1 ? ranks[0] : void 0;
    const range = row ? [row.cumulative - row.count + 1, row.cumulative] : null;
    const conflict = rankInput !== null && (!Number.isSafeInteger(rankInput) || rankInput <= 0 || !range || rankInput < range[0] || rankInput > range[1]);
    const score = conflict ? null : scoreInput ?? row?.score ?? null;
    const myRank = conflict ? null : rankInput ?? range?.[1] ?? null;
    const trends = hunanTrends(scoped, points, myRank, score !== null && score >= 0 && score <= 750 ? score : null);
    const lines = scoped.filter((r) => r.type === "admission");
    const plans = scoped.filter((r) => r.type === "plan").map((plan) => {
      if (plan.groupLineId !== void 0) return checkedGroup(plan, lines);
      if (plan.province !== "\u6E56\u5357" || plan.batch !== void 0 || plan.educationLevel !== "\u666E\u901A\u672C\u79D1" || plan.admissionType !== "\u666E\u901A" || !/^\d{3}$/.test(plan.groupCode || "")) return plan;
      const proof = groupLine(plan, lines);
      if (proof?.batch !== "\u672C\u79D1\u6279" || proof.groupName !== `\u7B2C${plan.groupCode}\u7EC4`) return plan;
      return { ...plan, batch: proof.batch, admissionType: "\u666E\u901A\u7C7B" };
    });
    const items = plans.filter((r) => r !== void 0).filter((r) => r.level === "major" && r.schoolName && r.majorName && ["\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09", "\u672C\u79D1\u666E\u901A\u6279", "\u672C\u79D1\u6279", "\u672C\u79D1"].includes(r.batch || "") && Number.isInteger(r.planCount) && r.planCount > 0 && eligible(r, lines, p.subjects)).map((plan) => {
      const line = groupLine(plan, lines);
      const delta = line && score !== null && Number.isFinite(score) && score >= 0 && score <= 750 ? score - line.minScore : null;
      const trend = line ? trends.matches.get(line) ?? null : null;
      const referenceDelta = delta !== null && trend?.reference != null ? score - trend.reference : delta;
      const band = referenceDelta === null ? "\u5F85\u6838" : referenceDelta < -20 ? "\u9AD8\u98CE\u9669" : referenceDelta < 0 ? "\u51B2" : referenceDelta < 10 ? "\u7A33" : "\u4FDD";
      const linePoints = line ? points.filter((point) => point.score === line.minScore) : [];
      const lineRank = linePoints.length === 1 ? linePoints[0]?.cumulative ?? null : null;
      const rankDelta = lineRank !== null && myRank !== null ? lineRank - myRank : null;
      const kind = plan.admissionType === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66" || plan.majorName.includes("\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") || line?.groupName?.includes("\u4E2D\u5916\u5408\u4F5C") ? "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66" : "\u666E\u901A\u7C7B";
      return { plan, line, delta, band, lineRank, rankDelta, kind, trend, referenceDelta };
    }).sort((a, b) => Math.abs(a.referenceDelta ?? Infinity) - Math.abs(b.referenceDelta ?? Infinity));
    return { valid, category, score, range, conflict, row, items, specialTrend: trends.special };
  }
  function schoolGroups(items) {
    const groups = /* @__PURE__ */ new Map();
    for (const item of items) {
      const p = item.plan;
      const key = JSON.stringify([
        p.province,
        p.year,
        p.category,
        p.schoolName,
        p.schoolCode,
        p.batch,
        p.admissionType,
        p.groupCode,
        p.groupCode ? null : groups.size
      ]);
      const group = groups.get(key) ?? [];
      group.push(item);
      groups.set(key, group);
    }
    return [...groups.values()];
  }
  var primary = ["\u7269\u7406", "\u5386\u53F2"];
  function replacesFirst(next, previous) {
    return next !== previous && primary.includes(next) && primary.includes(previous);
  }
  function secondaryFull(selected, value) {
    return !primary.includes(value) && selected.filter((s) => !primary.includes(s)).length >= 2;
  }
  function examFacts(province, year, selected, art, culture, test) {
    const hunan = province === "\u6E56\u5357" && year === "2026";
    const physics = selected.includes("\u7269\u7406"), history = selected.includes("\u5386\u53F2");
    const known = hunan && physics !== history;
    const valid = (s, max) => s.trim() !== "" && Number.isFinite(Number(s)) && Number(s) >= 0 && Number(s) <= max;
    return {
      undergraduate: art ? hunan ? "\u6587\u5316 320 \u5206 \xB7 \u7EDF\u8003 197 \u5206" : "" : known ? physics ? "400 \u5206" : "446 \u5206" : "",
      vocational: !art && known ? "200 \u5206" : "",
      combined: art && hunan && valid(culture, 750) && valid(test, 300) ? ((Number(culture) * 3 + Number(test) * 7) / 10).toFixed(1) : ""
    };
  }
  function ordinaryPreview(p) {
    return (!p.examType || p.examType === "\u666E\u901A\u7C7B") && (!p.batch || p.batch === "\u672C\u79D1\u6279");
  }
  function shortlist(items) {
    const used = /* @__PURE__ */ new Set();
    return ["\u51B2", "\u7A33", "\u4FDD"].flatMap((band) => {
      const pick = items.find((i) => i.kind === "\u666E\u901A\u7C7B" && i.band === band && i.plan.schoolName && !used.has(i.plan.schoolName));
      if (!pick) return [];
      used.add(pick.plan.schoolName);
      return [pick];
    });
  }
  function subjectMode(province, track) {
    if (track !== "\u65B0\u9AD8\u8003\u9009\u79D1") return "";
    if (["\u5317\u4EAC", "\u4E0A\u6D77", "\u5929\u6D25", "\u6D59\u6C5F", "\u5C71\u4E1C", "\u6D77\u5357"].includes(province)) return "3+3";
    return "\u6CB3\u5317 \u5C71\u897F \u5185\u8499\u53E4 \u8FBD\u5B81 \u5409\u6797 \u9ED1\u9F99\u6C5F \u6C5F\u82CF \u5B89\u5FBD \u798F\u5EFA \u6C5F\u897F \u6CB3\u5357 \u6E56\u5317 \u6E56\u5357 \u5E7F\u4E1C \u5E7F\u897F \u91CD\u5E86 \u56DB\u5DDD \u8D35\u5DDE \u4E91\u5357 \u9655\u897F \u7518\u8083 \u9752\u6D77 \u5B81\u590F".split(" ").includes(province) ? "3+1+2" : "";
  }
  function sameScoreHistory(rows, year, category, score) {
    const labels = year === 2024 ? ["\u666E\u901A\u9AD8\u8003\uFF08\u542B\u5168\u56FD\u6027\u52A0\u5206\uFF09", "\u666E\u901A\u9AD8\u8003\uFF08\u542B\u5168\u56FD\u6027\u548C\u5730\u65B9\u6027\u52A0\u5206\uFF09"] : ["\u666E\u901A\u9AD8\u8003"];
    return labels.flatMap((batch) => {
      const matches2 = rows.filter((r) => r.province === "\u6E56\u5357" && r.year === year && r.category === category && r.type === "rank" && r.score === score && !r.isRange && !r.scoreLabel && r.batch === batch && Number.isInteger(r.count) && Number.isInteger(r.cumulative) && r.count > 0 && r.cumulative >= r.count);
      return matches2.length === 1 ? matches2 : [];
    });
  }
  function specialPlans(rows, line) {
    if (line.type !== "admission" || line.level !== "group" || line.province !== "\u6E56\u5357" || line.batch !== "\u672C\u79D1\u6279" || line.round !== "\u7B2C\u4E00\u6B21\u6295\u6863" || !line.groupCode || !line.schoolName) return [];
    const type = ["\u56FD\u5BB6\u4E13\u9879", "\u9AD8\u6821\u4E13\u9879"].find((t) => line.groupName === `\u7B2C${line.groupCode}\u7EC4(${t})`);
    if (!type) return [];
    return rows.filter((r) => r.type === "plan" && r.level === "major" && r.year === line.year && r.province === line.province && r.category === line.category && r.schoolName === line.schoolName && r.groupCode === line.groupCode && r.batch === line.batch && r.admissionType === type + "\u8BA1\u5212" && r.majorName && Number.isInteger(r.planCount) && r.planCount > 0);
  }
  function filingReferences(rows, province, year, category, query) {
    const q = query.trim();
    return rows.filter((r) => r.type === "admission" && r.level === "group" && r.province === province && String(r.year) === year && r.category === category && r.schoolName && r.groupCode && r.batch && r.round && Number.isInteger(r.minScore) && r.minScore > 0 && r.minScore <= 750 && (r.schoolName.includes(q) || r.schoolCode?.includes(q)));
  }
  function majorHistory(rows, plan, year) {
    return rows.filter((r) => r.type === "admission" && r.level === "major" && r.province === plan.province && r.year === year && year < plan.year && r.category === plan.category && r.schoolName === plan.schoolName && r.majorName === plan.majorName && r.admissionType === plan.admissionType && (!r.schoolCode || !plan.schoolCode || r.schoolCode === plan.schoolCode) && Number.isFinite(r.minScore) && r.minScore > 0 && r.minScore <= 750);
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
    function show(packet, year) {
      if (signal.aborted) return;
      const reference = year !== o.profile.year;
      const profile = reference ? { ...o.profile, year, rank: "" } : o.profile;
      const result = recommend(profile, packet.records);
      const canAdd = o.canAdd && !reference;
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
      const heading = node("h2", (reference ? "\u5386\u53F2\u6F14\u7EC3" : "\u63A8\u8350\u9662\u6821\u4E0E\u4E13\u4E1A") + " \xB7 " + profile.province + " " + year + " " + category);
      const directory = new Map(o.schools.map((s) => [s.id, s]));
      const catalog = new Map(o.majors.map((m) => [m.id, m]));
      const info = node("div", "", "rec-score");
      info.append(
        node("strong", score !== null ? score + " \u5206" : "\u5206\u6570\u5F85\u6838"),
        node("span", range ? "\u540C\u5206\u4F4D\u6B21 " + range.join("\u2013") : "\u6682\u65E0\u7CBE\u786E\u540C\u5206\u4F4D\u6B21")
      );
      if (conflict) info.append(node("span", "\u586B\u5199\u4F4D\u6B21\u65E0\u6CD5\u4E0E\u540C\u5E74\u5206\u6570\u8868\u6838\u5BF9\uFF0C\u6682\u505C\u5206\u6863"));
      host.replaceChildren(heading, info);
      if (reference) {
        host.append(
          node("p", "\u6309\u9AD8\u8003\u4FE1\u606F\u5206\u6570\u5BF9\u7167 2026 \u5E74\u5386\u53F2\u8D44\u6599\uFF0C\u4E0D\u6CBF\u7528\u8DE8\u5E74\u4F4D\u6B21\u3002\u4EC5\u4F9B\u6D4F\u89C8\uFF0C\u4E0D\u5199\u5165 " + o.profile.year + " \u5E74\u5FD7\u613F\u8868\u3002", "rec-audit"),
          button("\u8FD4\u56DE\u9AD8\u8003\u4FE1\u606F\u5E74\u4EFD", () => load(o.profile.year))
        );
      } else if (o.manage) info.append(button(canAdd ? "\u6211\u7684\u5FD7\u613F\u8868" : "\u7BA1\u7406\u65B9\u6848", o.manage));
      function compareYears(trend) {
        const block = doc.createElement("details");
        block.className = "rec-trend";
        const { change, reference: reference2 } = trend;
        block.open = reference2 === null;
        const variation = change === 0 ? "\u4E0E\u4E0A\u5E74\u6301\u5E73" : "\u8F83\u4E0A\u5E74" + (change < 0 ? "\u51CF\u5C11 " : "\u589E\u52A0 ") + Math.abs(change) + " \u4EBA";
        block.append(node("summary", "\u8FD1\u4E09\u5E74\u5BF9\u6BD4 \xB7 " + variation + (reference2 === null ? "" : " \xB7 \u6F14\u7EC3\u7EBF " + reference2 + " \u5206")));
        for (const r of trend.rows) {
          const row = node("div", "", "rec-trend-row");
          const gap = r.rankDelta, diff = r.scoreDelta;
          const position = gap === null ? "\u4F4D\u6B21\u5F85\u6838" : gap === 0 ? "\u4E0E\u6211\u540C\u4F4D\u6B21" : (gap < 0 ? "\u9760\u524D " : "\u9760\u540E ") + Math.abs(gap) + " \u540D";
          const relative = diff === null ? "\u5206\u5DEE\u5F85\u6838" : diff === 0 ? "\u4E0E\u6211\u540C\u5206" : (diff > 0 ? "\u9AD8 " : "\u4F4E ") + Number(Math.abs(diff).toFixed(1)) + " \u5206";
          row.append(
            node("strong", r.year + " \u5E74 \xB7 " + r.group + " \u7EC4"),
            node("span", "\u8BA1\u5212 " + r.seats + " \u4EBA"),
            node("span", "\u7EC4\u7EBF " + r.score + " \u5206"),
            node("span", "\u672B\u4F4D " + r.rank + " \u540D"),
            node("span", position),
            node("span", "\u7B49\u6548 " + r.equivalent + " \u5206"),
            node("span", relative)
          );
          block.append(row);
        }
        block.append(
          node("p", trend.caution),
          node("p", "\u6309\u6E56\u5357\u672C\u79D1\u6279\u7269\u7406\u7C7B\u9996\u6295\u7EC4\u7EBF\uFF0C\u5728\u5404\u5E74\u4E00\u5206\u4E00\u6BB5\u8868\u53D6\u540C\u5206\u672B\u4F4D\uFF0C\u518D\u6362\u7B97\u4E3A 2026 \u5E74\u540C\u4F4D\u6B21\u5206\u6570\u30022024 \u5E74\u7528\u5168\u56FD\u6027\u52A0\u5206\u53E3\u5F84\u3002\u4F4D\u6B21\u5DEE\u548C\u5206\u5DEE\u5747\u76F8\u5BF9\u6211\u7684\u9AD8\u8003\u4FE1\u606F\u3002"),
          node("p", "\u8BA1\u5212\u4EBA\u6570\u636E\u5B66\u6821\u62DB\u751F\u7F51\uFF0C\u7701\u7EC4\u53F7\u6309\u516C\u5F00\u5206\u7EC4\u660E\u7EC6\u4EA4\u53C9\u6838\u5BF9\u3002")
        );
        if (reference2 !== null) block.append(node("p", change < 0 ? "\u4ECA\u5E74\u7F29\u62DB\uFF0C\u6F14\u7EC3\u53D6\u4E09\u5E74\u7B49\u6548\u5206\u6700\u9AD8\u503C\u3002" : "\u6F14\u7EC3\u53D6\u4E09\u5E74\u7B49\u6548\u5206\u4E2D\u4F4D\u6570\u4E0E\u5F53\u5E74\u7EC4\u7EBF\u4E2D\u7684\u8F83\u9AD8\u503C\u3002"));
        return block;
      }
      function popup(title) {
        const box = doc.createElement("dialog");
        box.className = "rec-popup";
        box.setAttribute("aria-label", title);
        const close = button("\u5173\u95ED", () => box.close());
        const head = node("header");
        head.append(node("h3", title), close);
        box.append(head);
        host.append(box);
        box.addEventListener("close", () => box.remove(), { once: true });
        box.showModal();
        return box;
      }
      if (profile.province === "\u6E56\u5357" && year === "2026" && score !== null && o.ranks) {
        const fetchRanks = o.ranks;
        info.append(button("\u5386\u5E74\u540C\u5206\u4F4D\u6B21", () => {
          const box = popup("\u5386\u5E74\u540C\u5206\u4F4D\u6B21");
          box.append(node("p", category + " \xB7 " + score + " \u5206 \xB7 \u540C\u5206\u8003\u751F\u7684\u4F4D\u6B21\u533A\u95F4\uFF0C\u4E0D\u80FD\u76F4\u63A5\u5F53\u4F5C\u8DE8\u5E74\u7B49\u6548\u5206\u3002"));
          for (const target of [2025, 2024]) {
            const section = node("section", "\u6B63\u5728\u67E5\u8BE2 " + target + " \u5E74\u2026");
            box.append(section);
            fetchRanks(String(target)).then((data) => {
              if (signal.aborted || !box.isConnected) return;
              const rows = sameScoreHistory(data.records, target, category, score);
              section.replaceChildren(node("h4", target + " \u5E74"));
              if (!rows.length) section.append(node("p", "\u6682\u65E0\u7CBE\u786E\u540C\u5206\u4F4D\u6B21"));
              for (const r of rows) {
                section.append(node("p", r.text + " \xB7 " + (r.cumulative - r.count + 1) + "\u2013" + r.cumulative + " \u540D"), evidence(r));
              }
            }).catch(() => {
              if (!signal.aborted && box.isConnected) section.textContent = target + " \u5E74\u4F4D\u6B21\u67E5\u8BE2\u5931\u8D25";
            });
          }
        }));
      }
      const references = filingReferences(packet.records, profile.province, year, category, "");
      if (references.length) host.append(node("p", "\u672C\u6B21\u5DF2\u6536\u5F55 " + new Set(references.map((r) => r.schoolName)).size + " \u6240\u9662\u6821\u7684\u6295\u6863\u8BB0\u5F55\u3002\u63A8\u8350\u4EC5\u542B\u6709\u5206\u4E13\u4E1A\u8BA1\u5212\u4E14\u5339\u914D\u9009\u79D1\u7684\u9879\u76EE\uFF0C\u7F3A\u5931\u4E0D\u4EE3\u8868\u4E0D\u62DB\u751F\u3002", "rec-scope"));
      if (references.length) info.append(button("\u6295\u6863\u7EBF\u67E5\u8BE2", () => {
        const box = popup("\u6295\u6863\u7EBF\u67E5\u8BE2");
        const search2 = doc.createElement("input");
        search2.placeholder = "\u9662\u6821\u540D\u79F0\u6216\u4EE3\u53F7";
        search2.setAttribute("aria-label", search2.placeholder);
        const total = node("p"), results = node("ul");
        box.append(node("p", profile.province + " " + year + " " + category + " \xB7 \u4E13\u9879\u987B\u53E6\u6838\u8D44\u683C\uFF0C\u4EC5\u5C55\u793A\u5DF2\u6838\u5BF9\u7684\u8BA1\u5212\u3002\u672A\u5217\u8BA1\u5212\u4E0D\u4EE3\u8868\u4E0D\u62DB\u751F\u3002"), search2, total, results);
        function update() {
          const rows = filingReferences(references, profile.province, year, category, search2.value);
          total.textContent = "\u5171 " + rows.length + " \u6761\u7EC4\u7EBF";
          results.replaceChildren();
          let shown = 0;
          function more() {
            const slice = rows.slice(shown, shown + 30);
            for (const row of slice) {
              const li = node("li", [row.schoolName, row.schoolCode, row.groupName || row.groupCode, row.batch, row.round, row.minScore + " \u5206"].join(" \xB7 "));
              li.append(evidence(row));
              const plans = specialPlans(packet.records, row);
              if (plans.length) {
                const panel = node("div", "", "rec-major");
                panel.hidden = true;
                const toggle = button("\u67E5\u770B\u8BA1\u5212\uFF08" + plans.length + "\uFF09", () => {
                  panel.hidden = !panel.hidden;
                  toggle.setAttribute("aria-expanded", String(!panel.hidden));
                  if (panel.hidden || panel.childElementCount) return;
                  const ranks = sameScoreHistory(packet.records, row.year, category, row.minScore);
                  panel.append(node("strong", "\u987B\u53E6\u6838\u4E13\u9879\u8D44\u683C \xB7 \u5DF2\u6536\u5F55 " + plans.reduce((n, p) => n + p.planCount, 0) + " \u4EBA" + (ranks.length === 1 ? " \xB7 \u7EC4\u7EBF\u540C\u5206\u672B\u4F4D " + ranks[0].cumulative + " \u540D" : "")));
                  if (result.specialTrend?.line === row) panel.append(compareYears(result.specialTrend));
                  for (const plan of plans) {
                    panel.append(node("p", [plan.majorName, plan.planCount + " \u4EBA", plan.subjectRequirements].join(" \xB7 ")), evidence(plan));
                  }
                });
                toggle.setAttribute("aria-expanded", "false");
                li.append(toggle, panel);
              }
              results.append(li);
            }
            shown += slice.length;
            if (shown < rows.length) {
              const next = button("\u52A0\u8F7D\u66F4\u591A", () => {
                next.remove();
                more();
              });
              results.append(next);
            }
          }
          more();
        }
        search2.oninput = update;
        update();
        search2.focus();
      }));
      if (!items.length) {
        host.append(node("p", "\u6682\u65E0\u8BE5\u5E74\u5EA6\u53EF\u6838\u5BF9\u7684\u666E\u901A\u672C\u79D1\u4E13\u4E1A\u8BA1\u5212\u3002\u672A\u6536\u5F55\u4E0D\u4EE3\u8868\u4E0D\u62DB\u751F\uFF0C\u672A\u4F7F\u7528\u5176\u4ED6\u5E74\u4EFD\u66FF\u4EE3\u3002"));
        if (!reference && Number(year) > 2026 && profile.score) host.append(button("\u67E5\u770B 2026 \u5E74\u5386\u53F2\u6F14\u7EC3", () => load("2026")));
        return;
      }
      const comparable = items.filter((i) => i.trend).length;
      const details = node("details");
      details.append(
        node("summary", comparable ? "\u5982\u4F55\u5206\u6863 \xB7 \u542B\u4E09\u5E74\u5BF9\u6BD4" : "\u5982\u4F55\u5206\u6863 \xB7 \u540C\u5E74\u4E13\u4E1A\u7EC4\u6295\u6863\u5206\u5DEE\u6F14\u7EC3"),
        node("p", "\u6309\u6A21\u62DF\u5206\u6570\u51CF\u6F14\u7EC3\u7EBF\u5206\u6863\u3002\u901A\u5E38\u4F7F\u7528\u540C\u5E74\u540C\u79D1\u7C7B\u672C\u79D1\u4E13\u4E1A\u7EC4\u6295\u6863\u7EBF\u3002\u4F4E\u4E8E \u221220 \u5206\u4E3A\u9AD8\u98CE\u9669\uFF0C\u221220 \u81F3\u4E0D\u8DB3 0 \u5206\u4E3A\u51B2\uFF0C0 \u81F3\u4E0D\u8DB3 10 \u5206\u4E3A\u7A33\uFF0C10 \u5206\u53CA\u4EE5\u4E0A\u4E3A\u4FDD\u3002\u4EC5\u4E3A\u7EC3\u4E60\u9608\u503C\uFF0C\u4E0D\u4EE3\u8868\u4E13\u4E1A\u5F55\u53D6\u7EBF\u3001\u8D44\u683C\u6216\u5F55\u53D6\u6982\u7387\u3002"),
        node("p", "\u4EC5\u5C55\u793A\u5DF2\u6536\u5F55\u4E14\u80FD\u6838\u5BF9\u9009\u79D1\u7684\u666E\u901A\u7C7B\u53CA\u4E2D\u5916\u5408\u4F5C\u672C\u79D1\u8BA1\u5212\u3002\u5408\u4F5C\u9879\u76EE\u987B\u6838\u5BF9\u8D39\u7528\u548C\u5916\u8BED\u8981\u6C42\uFF0C\u5B9A\u5236\u65B9\u6848\u4E0D\u81EA\u52A8\u7EB3\u5165\u3002\u7EC4\u7EBF\u540C\u5206\u672B\u4F4D\u53D6\u81EA\u540C\u5E74\u4E00\u5206\u4E00\u6BB5\u8868\u3002\u804C\u4E1A\u5173\u952E\u8BCD\u6309\u4E13\u4E1A\u76EE\u5F55\u6807\u7B7E\u7B5B\u9009\uFF0C\u4E0D\u4EE3\u8868\u5C31\u4E1A\u7387\u3002\u7F3A\u5C11\u552F\u4E00\u5BF9\u5E94\u7EC4\u7EBF\u6216\u53EF\u7528\u5206\u6570\u65F6\u6807\u4E3A\u5F85\u6838\u3002\u6570\u636E\u7248\u672C " + packet.version)
      );
      if (comparable) details.append(node("p", "\u6709\u4E09\u5E74\u53EF\u6BD4\u8D44\u6599\u7684 " + comparable + " \u7EC4\u6309\u5F53\u5E74\u7EC4\u7EBF\u548C\u4E09\u5E74\u7B49\u6548\u5206\u4E2D\u4F4D\u6570\u4E2D\u8F83\u9AD8\u8005\u6F14\u7EC3\u3002\u8F83\u4E0A\u5E74\u7F29\u62DB\u65F6\u53D6\u4E09\u5E74\u6700\u9AD8\u503C\u3002\u5176\u4F59\u6309\u5F53\u5E74\u7EC4\u7EBF\u6F14\u7EC3\u3002\u8BED\u79CD\u3001\u4F53\u68C0\u7B49\u9650\u5236\u987B\u53E6\u67E5\u62DB\u751F\u7AE0\u7A0B\u3002"));
      if (result.row) details.append(evidence(result.row));
      host.append(details);
      if (o.customize && !reference) {
        const picks = node("section", "", "exam-picks");
        picks.append(node("h3", "\u5B9A\u5236\u65B9\u6848"), node("p", "\u6BCF\u6863\u6309\u6F14\u7EC3\u7EBF\u5206\u5DEE\u7EDD\u5BF9\u503C\u9009\u53D6\u4E00\u6240\u4E0D\u540C\u9662\u6821\uFF0C\u672A\u5339\u914D\u6863\u4F4D\u7559\u7A7A\u3002\u8BF7\u5728\u4E0B\u65B9\u6838\u5BF9\u540E\u52A0\u5165\u8349\u7A3F\u3002"));
        for (const item of shortlist(items)) {
          picks.append(node("article", item.band + " \xB7 " + item.plan.schoolName + " \xB7 " + (item.plan.groupCode || "\u5F85\u6838") + " \u7EC4 \xB7 " + item.plan.majorName));
        }
        if (!picks.querySelector("article")) picks.append(node("p", "\u6682\u65E0\u53EF\u5206\u6863\u7684\u65B9\u6848\uFF0C\u8BF7\u6838\u5BF9\u6210\u7EE9\u548C\u6570\u636E\u5E74\u4EFD\u3002"));
        host.append(picks);
      }
      function asEntry(item) {
        const { plan } = item;
        return {
          schoolId: schools.get(plan.schoolName) || "",
          majorId: majors.get(plan.majorName) || "",
          groupCode: plan.groupCode || "",
          note: [plan.year, plan.category, plan.batch, plan.admissionType, plan.subjectRequirements, plan.sourceLocator].join(" \xB7 ").slice(0, 600)
        };
      }
      if (canAdd) {
        let high = 0, unknown = 0;
        const checks = [];
        for (const entry of o.entries) {
          const found = items.filter((item) => duplicate([entry], asEntry(item)));
          const match = entry.schoolId && entry.majorId && found.length === 1 ? found[0] : void 0;
          const label = [directory.get(entry.schoolId)?.name || "\u9662\u6821\u5F85\u6838", entry.groupCode ? entry.groupCode + " \u7EC4" : "\u672A\u5217\u7EC4\u53F7", catalog.get(entry.majorId)?.name || "\u4E13\u4E1A\u5F85\u6838"].join(" \xB7 ");
          checks.push({ label, band: match?.band || "\u5F85\u6838" });
          if (!match || match.band === "\u5F85\u6838") unknown++;
          else if (match.band === "\u9AD8\u98CE\u9669") high++;
        }
        info.append(button("\u9632\u6389\u6863\u8BCA\u65AD", () => {
          const box = popup("\u9632\u6389\u6863\u8BCA\u65AD");
          box.append(node("p", "\u4EC5\u68C0\u67E5\u5F53\u524D\u5206\u5DEE\u5206\u6863\u53CA\u8BA1\u5212\u5339\u914D\uFF0C\u4E0D\u5224\u65AD\u8D44\u683C\u3001\u8C03\u5242\u3001\u9000\u6863\u6216\u5F55\u53D6\u6982\u7387\u3002"));
          if (!checks.length) box.append(node("p", "\u5FD7\u613F\u8868\u4E3A\u7A7A\uFF0C\u8BF7\u5148\u52A0\u5165\u4E13\u4E1A\u3002"));
          else if (!checks.some((c) => c.band === "\u4FDD")) box.append(node("strong", "\u6682\u65E0\u4FDD\u5E95 \xB7 \u53EF\u5728\u4FDD\u5E95\u6863\u6838\u5BF9\u4E13\u4E1A\u548C\u9662\u6821\u3002"));
          const ul = node("ol");
          for (const check of checks) ul.append(node("li", check.label + " \xB7 " + check.band + (check.band === "\u5F85\u6838" ? "\uFF0C\u8BF7\u9010\u9879\u6838\u5BF9\u9009\u79D1\u53CA\u8BA1\u5212" : "")));
          box.append(ul);
        }));
        host.append(node("p", "\u5F53\u524D\u8868 \xB7 \u9AD8\u98CE\u9669 " + high + " \u9879 \xB7 \u65E0\u6CD5\u552F\u4E00\u5206\u6863 " + unknown + " \u9879", "rec-audit"));
      } else if (!reference) host.append(node("p", "\u53EF\u5148\u6D4F\u89C8\u63A8\u8350\uFF0C\u521B\u5EFA\u6216\u5207\u6362\u5230\u540C\u7701\u540C\u5E74\u7684\u65B9\u6848\u540E\u518D\u52A0\u5165\u3002"));
      const filters = reference ? {} : o.filters;
      let { mode = "\u9662\u6821", band = "\u5168\u90E8", limit = 6 } = filters;
      const tabs = node("div", "", "rec-tabs rec-bands"), tools = node("div", "", "rec-tools");
      const modes = node("div", "", "rec-tabs rec-modes");
      const input = doc.createElement("input");
      input.value = filters.query || "";
      input.type = "search";
      input.dataset.recSearch = "";
      const count = node("p", "", "rec-total"), list = node("div", "", "rec-results");
      count.setAttribute("aria-live", "polite");
      function school(i) {
        return directory.get(schools.get(i.plan.schoolName) || "");
      }
      function major(i) {
        return catalog.get(majors.get(i.plan.majorName) || "");
      }
      function select(key, label, values) {
        const field = doc.createElement("select");
        field.setAttribute("aria-label", label);
        field.add(new Option(key === "sort" ? "\u6392\u5E8F \xB7 \u6F14\u7EC3\u5206\u5DEE\u6700\u8FD1" : label + " \xB7 \u4E0D\u9650", ""));
        for (const v of new Set(values)) if (v) field.add(new Option(v, v));
        field.value = filters[key] || "";
        field.onchange = () => {
          if (key === "region") filters.city = "";
          if (key === "discipline") filters.major = "";
          if (key === "kind" && field.value === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") filters.excludeCoop = false;
          filters[key] = field.value;
          restart();
        };
        tools.append(field);
        return field;
      }
      tools.append(modes);
      const region = select("region", "\u9662\u6821\u5730\u533A", items.map((i) => school(i)?.province));
      const discipline = select("discipline", "\u5B66\u79D1\u95E8\u7C7B", items.map((i) => major(i)?.discipline));
      const owner = select("owner", "\u529E\u5B66\u6027\u8D28", items.map((i) => school(i)?.ownership));
      const job = select("job", "\u804C\u4E1A\u5173\u952E\u8BCD", items.flatMap((i) => major(i)?.keywords || []));
      const kind = select("kind", "\u62DB\u751F\u7C7B\u578B", items.map((i) => i.kind));
      const sort = select("sort", "\u6392\u5E8F", ["\u7EC4\u7EBF\u4ECE\u9AD8\u5230\u4F4E", "\u7EC4\u7EBF\u4ECE\u4F4E\u5230\u9AD8", "\u4F4D\u6B21\u6700\u63A5\u8FD1", "\u9662\u6821\u540D\u79F0"]);
      const intent = button("\u610F\u5411", () => {
        const box = popup("\u586B\u62A5\u610F\u5411");
        const check = doc.createElement("input");
        check.type = "checkbox";
        check.checked = !!filters.excludeCoop;
        const label = doc.createElement("label");
        label.append(check, doc.createTextNode("\u4E0D\u542B\u4E2D\u5916\u5408\u4F5C"));
        function choice(title, values, current) {
          const field = doc.createElement("select");
          field.setAttribute("aria-label", title);
          field.add(new Option(title + " \xB7 \u4E0D\u9650", ""));
          for (const v of new Set(values)) if (v) field.add(new Option(v, v));
          field.value = current || "";
          box.append(field);
          return field;
        }
        box.append(node("p", "\u5728\u5F53\u524D\u63A8\u8350\u4E2D\u8FDB\u4E00\u6B65\u7B5B\u9009\uFF0C\u79BB\u5F00\u672C\u6B21\u65B9\u6848\u540E\u4E0D\u4FDD\u7559\u3002"));
        const city = choice("\u610F\u5411\u57CE\u5E02", items.filter((i) => !region.value || school(i)?.province === region.value).map((i) => school(i)?.city), filters.city);
        const majorName = choice("\u610F\u5411\u4E13\u4E1A", items.filter((i) => !discipline.value || major(i)?.discipline === discipline.value).map((i) => i.plan.majorName), filters.major);
        box.append(label, button("\u5E94\u7528\u610F\u5411", () => {
          Object.assign(filters, { city: city.value, major: majorName.value, excludeCoop: check.checked });
          if (check.checked && kind.value === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") {
            kind.value = "";
            filters.kind = "";
          }
          box.close();
          restart();
        }));
      });
      const search = button("\u641C\u7D22", () => {
        restart();
        count.focus();
      });
      search.className = "rec-search-btn";
      count.tabIndex = -1;
      input.onkeydown = (e) => {
        if (e.key === "Enter") search.click();
      };
      tools.append(intent, input, search, button("\u91CD\u7F6E", () => {
        input.value = "";
        band = "\u5168\u90E8";
        filters.compare = false;
        for (const field of [region, discipline, owner, job, kind, sort]) {
          field.value = "";
        }
        Object.assign(filters, { city: "", major: "", kind: "", excludeCoop: false, region: "", discipline: "", owner: "", job: "", sort: "" });
        restart();
      }));
      const compare = button("\u4E09\u5E74\u5BF9\u6BD4 " + comparable + " \u7EC4", () => {
        filters.compare = !filters.compare;
        band = "\u5168\u90E8";
        restart();
      });
      if (comparable) tools.prepend(compare);
      host.append(tabs, tools, count, list);
      function restart() {
        limit = 6;
        filters.opened = "";
        draw();
      }
      function subjectCount(rows) {
        return new Set(rows.map((i) => i.plan.majorName)).size;
      }
      function admissionWarning(plan) {
        const text = /外语(?:语种|成绩|单科)|语种|英语考生|色盲|色弱|体检|慎报|限招|不招|不予录取|不得报考|特殊要求|另有要求|较好的英语基础|不得转入|招考方向 试验班|谨慎报考|慎重报考|不允许转专业|学费为|办学地点/.test(plan.text || "") ? plan.text : void 0;
        return plan.notice || text;
      }
      function detail(item) {
        const { plan, line } = item;
        const part = node("div", "", "rec-major");
        part.append(node("strong", plan.majorName), node("p", [plan.subjectRequirements, "\u8BA1\u5212 " + plan.planCount + " \u4EBA"].join(" \xB7 ")));
        const requirement = admissionWarning(plan);
        if (requirement) part.append(node("p", requirement, "rec-warning"));
        const proof = node("details");
        proof.append(node("summary", "\u67E5\u770B\u8BA1\u5212\u4E0E\u6765\u6E90"), node("p", plan.text || plan.admissionType || "\u62DB\u751F\u7C7B\u578B\u5F85\u6838"), evidence(plan));
        if (plan.noticeUrl && /^https:\/\//.test(plan.noticeUrl)) {
          const requirementLink = doc.createElement("a");
          requirementLink.href = plan.noticeUrl;
          requirementLink.target = "_blank";
          requirementLink.rel = "noopener noreferrer";
          requirementLink.textContent = "\u67E5\u770B\u6821\u65B9\u62DB\u751F\u8981\u6C42 \u2197";
          proof.append(requirementLink);
        }
        if (plan.groupSource) proof.append(node("p", plan.groupSource));
        if (line) proof.append(evidence(line));
        part.append(proof);
        if (o.history && plan.year > 2024) part.append(button("\u5386\u5E74\u5F55\u53D6", () => {
          const box = popup("\u5386\u5E74\u5F55\u53D6");
          box.append(
            node("p", [plan.schoolName, plan.majorName, profile.province, category, plan.admissionType].join(" \xB7 ")),
            node("p", "\u540C\u540D\u4E13\u4E1A\u5F80\u5E74\u8BB0\u5F55\uFF0C\u6279\u6B21\u3001\u6821\u533A\u548C\u9009\u79D1\u53EF\u80FD\u4E0D\u540C\uFF0C\u4E0D\u4F5C\u4E3A\u5F53\u5E74\u7EC4\u7EBF\u3002")
          );
          for (let y = plan.year - 1; y >= Math.max(2024, plan.year - 2); y--) {
            const section = node("section", y + " \u5E74\u67E5\u8BE2\u4E2D\u2026");
            box.append(section);
            const target = y;
            o.history(String(target)).then((old) => {
              if (!box.open || signal.aborted) return;
              const matches2 = majorHistory(old.records, plan, target);
              section.textContent = matches2.length ? "" : target + " \u5E74 \xB7 \u6682\u65E0\u5BF9\u5E94\u8BB0\u5F55";
              for (const row of matches2) {
                const source = old.sources.find((s) => s.id === row.sourceId);
                section.append(
                  node("strong", target + " \u5E74 \xB7 \u6700\u4F4E " + row.minScore + " \u5206 \xB7 \u4F4D\u6B21 " + (row.minRank || "\u672A\u63D0\u4F9B")),
                  node("p", [row.batch || "\u6279\u6B21\u672A\u63D0\u4F9B", row.subjectRequirements, row.sourceLocator].filter(Boolean).join(" \xB7 "))
                );
                if (source && /^https?:\/\//.test(source.url)) {
                  const link = doc.createElement("a");
                  link.href = source.url;
                  link.textContent = source.title;
                  link.rel = "noopener noreferrer";
                  link.target = "_blank";
                  section.append(link);
                }
              }
            }).catch(() => {
              section.textContent = target + " \u5E74 \xB7 \u67E5\u8BE2\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5";
            });
          }
        }));
        if (canAdd) {
          const entry = asEntry(item);
          const linked = entry.schoolId && entry.majorId;
          const exists = linked && duplicate(o.entries, entry);
          const add = button(!linked ? "\u76EE\u5F55\u672A\u552F\u4E00\u5BF9\u5E94\uFF0C\u8BF7\u624B\u52A8\u6838\u5BF9" : exists ? "\u5DF2\u52A0\u5165" : "\u52A0\u5165\u5FD7\u613F\u8868", () => {
            if (!signal.aborted) o.add(entry);
          });
          add.disabled = !linked || !!exists;
          part.append(add);
        }
        return part;
      }
      function schoolCards(items2) {
        const cards = [];
        const unnumbered = /* @__PURE__ */ new Map();
        for (const group of schoolGroups(items2)) {
          const plan = group[0].plan;
          if (plan.groupCode) {
            cards.push(group);
            continue;
          }
          const key = JSON.stringify([plan.schoolName, plan.schoolCode, plan.batch, plan.admissionType]);
          const existing = unnumbered.get(key);
          if (existing) existing.push(...group);
          else {
            unnumbered.set(key, group);
            cards.push(group);
          }
        }
        return cards;
      }
      function card(rows) {
        const first = rows[0];
        const { plan, line, delta, lineRank } = first;
        const info2 = school(first);
        const el = node("article", "", "rec-card");
        const badge = node("b", first.band);
        badge.dataset.tier = first.band;
        const title = node("h3", plan.schoolName + (plan.groupCode ? " \u3014" + plan.groupCode + " \u7EC4\u3015" : " \xB7 \u672A\u5217\u7EC4\u53F7\uFF0C\u9010\u9879\u6838\u9A8C"));
        title.prepend(badge);
        const meta = [info2?.province, info2?.city, info2?.ownership === "\u672A\u6807\u6CE8" ? "" : info2?.ownership, info2?.supervisor, plan.batch, first.kind].filter(Boolean);
        el.append(title, node("p", meta.join(" / "), "rec-meta"));
        const metrics = node("div", "", "rec-metrics");
        function metric(label, value) {
          const block = node("span", label);
          block.append(node("strong", value));
          metrics.append(block);
        }
        metric("\u9662\u6821\u4EE3\u53F7", line?.schoolCode || "\u5F85\u6838");
        const requirements = [...new Set(rows.map((i) => i.plan.subjectRequirements))];
        metric("\u9009\u79D1\u8981\u6C42", requirements.length === 1 ? requirements[0] : "\u8BE6\u89C1\u5404\u4E13\u4E1A");
        metric(year + " \u7EC4\u6295\u6863\u7EBF", line ? line.minScore + " \u5206" : "\u5F85\u6838");
        metric("\u7EC4\u7EBF\u540C\u5206\u672B\u4F4D", lineRank ? String(lineRank) : "\u5F85\u6838");
        metric("\u6211\u7684\u5206\u5DEE", delta === null ? "\u5F85\u6838" : (delta > 0 ? "+" : "") + Number(delta.toFixed(1)) + " \u5206");
        if (first.rankDelta !== null) metric("\u7EC4\u7EBF\u6BD4\u6211", first.rankDelta === 0 ? "\u540C\u4F4D\u6B21" : (first.rankDelta < 0 ? "\u9760\u524D " : "\u9760\u540E ") + Math.abs(first.rankDelta) + " \u540D");
        if (first.kind === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") el.append(node("p", "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66 \xB7 \u8BF7\u6838\u5BF9\u5B66\u8D39\u3001\u5916\u8BED\u53CA\u57F9\u517B\u5730\u70B9", "rec-warning"));
        const condition = admissionWarning(plan);
        const previewWarning = rows.length === 1 && mode === "\u9662\u6821" && condition ? node("p", condition, "rec-warning") : null;
        if (previewWarning) el.append(previewWarning);
        if (info2?.admissionsUrl && /^https?:\/\//.test(info2.admissionsUrl)) {
          const link = doc.createElement("a");
          link.textContent = "\u62DB\u751F\u5B98\u7F51 \u2197";
          link.href = info2.admissionsUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          el.append(link);
        }
        if (rows.length > 1 && plan.groupCode) metric("\u5339\u914D\u8BA1\u5212\u5408\u8BA1", rows.reduce((n, i) => n + i.plan.planCount, 0) + " \u4EBA");
        if (rows.length === 1) metric("\u4E13\u4E1A\u8BA1\u5212", plan.planCount + " \u4EBA");
        if (first.trend && first.referenceDelta !== null) {
          const d = first.referenceDelta;
          metric("\u6F14\u7EC3\u5206\u5DEE", (d > 0 ? "+" : "") + Number(d.toFixed(1)) + " \u5206");
        }
        el.append(metrics);
        if (first.trend) el.append(compareYears(first.trend));
        if (mode === "\u9662\u6821") el.append(node("p", [...new Set(rows.map((i) => i.plan.majorName))].slice(0, 3).join("\u3001") + (subjectCount(rows) > 3 ? " \u7B49" : ""), "rec-examples"));
        if (mode === "\u4E13\u4E1A") {
          el.append(detail(first));
        } else {
          let setOpen2 = function(open) {
            toggle.setAttribute("aria-expanded", String(open));
            panel.hidden = !open;
            if (previewWarning) previewWarning.hidden = open;
            if (open && !panel.childElementCount) panel.append(...rows.map(detail));
          };
          var setOpen = setOpen2;
          const key = JSON.stringify([plan.schoolName, plan.groupCode, plan.schoolCode, plan.batch, plan.sourceId, plan.sourceLocator]);
          const panel = node("div", "", "rec-panel");
          const toggle = button("\u53EF\u586B\u4E13\u4E1A\uFF08" + subjectCount(rows) + "\uFF09", () => {
            const open = Boolean(panel.hidden);
            filters.opened = open ? key : "";
            setOpen2(open);
          });
          toggle.className = "rec-expand";
          setOpen2(filters.opened === key);
          el.append(toggle, panel);
        }
        return el;
      }
      function draw() {
        Object.assign(filters, { mode, band, limit, query: input.value });
        const key = mode === "\u9662\u6821" ? "schoolName" : "majorName";
        const q = input.value.trim().toLowerCase();
        intent.setAttribute("aria-pressed", String(!!(filters.city || filters.major || filters.excludeCoop)));
        intent.title = [filters.city, filters.major, filters.excludeCoop ? "\u4E0D\u542B\u4E2D\u5916\u5408\u4F5C" : ""].filter(Boolean).join(" \xB7 ");
        compare.setAttribute("aria-pressed", String(!!filters.compare));
        const pool = items.filter((item) => (!filters.compare || !comparable || item.trend) && item.plan[key].toLowerCase().includes(q) && (!filters.excludeCoop || item.kind !== "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66") && (!filters.city || school(item)?.city === filters.city) && (!filters.major || item.plan.majorName === filters.major) && (!kind.value || item.kind === kind.value) && (!region.value || school(item)?.province === region.value) && (!discipline.value || major(item)?.discipline === discipline.value) && (!owner.value || school(item)?.ownership === owner.value) && (!job.value || major(item)?.keywords?.includes(job.value)));
        modes.replaceChildren(...["\u9662\u6821", "\u4E13\u4E1A"].map((value) => {
          const b = button("\u6309" + value, () => {
            mode = value;
            input.value = "";
            restart();
          });
          b.setAttribute("aria-pressed", String(mode === value));
          return b;
        }));
        input.placeholder = "\u8F93\u5165" + mode + "\u540D\u79F0\u7B5B\u9009";
        input.setAttribute("aria-label", input.placeholder);
        const labels = { "\u51B2": "\u51B2\u51FB", "\u7A33": "\u7A33\u59A5", "\u4FDD": "\u4FDD\u5E95", "\u5168\u90E8": "\u5168\u90E8" + mode };
        tabs.replaceChildren(...["\u51B2", "\u7A33", "\u4FDD", "\u5168\u90E8", "\u9AD8\u98CE\u9669", "\u5F85\u6838"].map((value) => {
          const hits = value === "\u5168\u90E8" ? pool : pool.filter((i) => i.band === value);
          const n = new Set(hits.map((i) => i.plan[key])).size;
          const b = button((labels[value] || value) + " " + n, () => {
            band = value;
            restart();
          });
          b.dataset.band = value;
          b.setAttribute("aria-pressed", String(value === band));
          return b;
        }));
        const filtered = pool.filter((i) => band === "\u5168\u90E8" || i.band === band);
        count.textContent = filtered.length ? "\u5171 " + new Set(filtered.map((i) => i.plan.schoolName)).size + " \u6240\u9662\u6821 \xB7 " + subjectCount(filtered) + " \u4E2A\u4E13\u4E1A \xB7 " + filtered.length + " \u6761\u8BA1\u5212\uFF0C\u5206\u6863\u6309" + mode + "\u540D\u79F0\u53BB\u91CD" : "\u672A\u5339\u914D\uFF0C\u8BF7\u66F4\u6362\u5173\u952E\u8BCD\u6216\u5206\u6863";
        if (intent.title) count.textContent += " \xB7 \u610F\u5411 " + intent.title;
        const cards = mode === "\u9662\u6821" ? schoolCards(filtered) : filtered.map((i) => [i]);
        if (sort.value === "\u9662\u6821\u540D\u79F0") cards.sort((a, b) => a[0].plan.schoolName.localeCompare(b[0].plan.schoolName, "zh-CN"));
        else if (sort.value === "\u4F4D\u6B21\u6700\u63A5\u8FD1") cards.sort((a, b) => Math.abs(a[0].rankDelta ?? Infinity) - Math.abs(b[0].rankDelta ?? Infinity));
        else if (sort.value) {
          const dir = sort.value === "\u7EC4\u7EBF\u4ECE\u9AD8\u5230\u4F4E" ? -1 : 1;
          cards.sort((a, b) => (a[0].line?.minScore ?? dir * Infinity) * dir - (b[0].line?.minScore ?? dir * Infinity) * dir);
        }
        list.replaceChildren(...cards.slice(0, limit).map(card));
        if (cards.length > limit) list.append(button("\u663E\u793A\u66F4\u591A", () => {
          limit += 12;
          draw();
        }));
      }
      input.addEventListener("input", restart, { signal });
      draw();
    }
    function load(year = o.profile.year) {
      host.replaceChildren(node("p", "\u6B63\u5728\u6838\u5BF9\u5206\u6570\u4E0E\u62DB\u751F\u8BA1\u5212\u2026"));
      o.load(year).then((packet) => show(packet, year)).catch(() => {
        if (!signal.aborted) host.replaceChildren(node("p", "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u62DB\u751F\u8D44\u6599\uFF0C\u624B\u52A8\u586B\u62A5\u4ECD\u53EF\u4F7F\u7528\u3002"), button("\u91CD\u8BD5", () => load(year)));
      });
    }
    load();
    return () => controller.abort();
  }
  return __toCommonJS(recommendations_exports);
})();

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
    planLimit: () => planLimit,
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
    return list.some((item) => (!next.id || item.id !== next.id) && item.schoolId === next.schoolId && (item.planId && next.planId ? item.planId === next.planId : (item.majorId || "") === (next.majorId || "") && (!!item.majorId || !item.planId && !next.planId)) && (item.groupCode || "").trim() === (next.groupCode || "").trim());
  }
  function audit(list) {
    return {
      schools: new Set(list.map((item) => item.schoolId)).size,
      majorsPending: list.filter((item) => !item.majorId && !(item.planId && item.planMajor?.trim())).length,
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
    return rows.filter((r) => r.type === "plan" && r.level === "major" && r.year === line.year && r.province === line.province && r.category === line.category && r.schoolName === line.schoolName && r.groupCode === line.groupCode && (r.batch === line.batch || r.batch === "\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09") && r.admissionType === type + "\u8BA1\u5212" && r.majorName && Number.isInteger(r.planCount) && r.planCount > 0);
  }
  function filingReferences(rows, province, year, category, query) {
    const q = query.trim();
    return rows.filter((r) => r.type === "admission" && r.level === "group" && r.province === province && String(r.year) === year && r.category === category && r.schoolName && r.groupCode && r.batch && r.round && Number.isInteger(r.minScore) && r.minScore > 0 && r.minScore <= 750 && (r.schoolName.includes(q) || r.schoolCode?.includes(q)));
  }
  function majorHistory(rows, plan, year) {
    return rows.filter((r) => r.type === "admission" && r.level === "major" && r.province === plan.province && r.year === year && year < plan.year && r.category === plan.category && r.schoolName === plan.schoolName && r.majorName === plan.majorName && r.admissionType === plan.admissionType && (!r.schoolCode || !plan.schoolCode || r.schoolCode === plan.schoolCode) && Number.isFinite(r.minScore) && r.minScore > 0 && r.minScore <= 750);
  }

  // src/modules/admissions/domain/hn-major-details.ts
  var details = {
    "whu-whu-plan-18-2026-da39a3-16": { name: "\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528", group: "107", type: "\u666E\u901A\u7C7B", seats: 8, subjects: "\u7269\u7406", code: "031", codeRow: 3, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-17": { name: "\u7ECF\u6D4E\u5B66(\u6570\u667A\u7ECF\u6D4E\u4E0E\u7BA1\u7406\u521B\u65B0\u73ED)", group: "107", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406", code: "032", codeRow: 4, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-18": { name: "\u7ECF\u6D4E\u5B66\u7C7B", group: "107", type: "\u666E\u901A\u7C7B", seats: 10, subjects: "\u7269\u7406", code: "033", codeRow: 5, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-15": { name: "\u6CD5\u5B66", group: "107", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406", code: "034", codeRow: 6, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-20": { name: "\u5BC6\u7801\u79D1\u5B66\u4E0E\u6280\u672F(\u521B\u65B0\u73ED)", group: "108", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "035", codeRow: 7, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-22": { name: "\u8BA1\u7B97\u673A\u7C7B(\u56FD\u5BB6\u7F51\u7EDC\u5B89\u5168\u5B66\u9662)", group: "108", type: "\u666E\u901A\u7C7B", seats: 8, subjects: "\u7269\u7406+\u5316\u5B66", code: "036", codeRow: 8, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-21": { name: "\u8BA1\u7B97\u673A\u79D1\u5B66\u4E0E\u6280\u672F(\u5F18\u6BC5\u73ED)", group: "108", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "037", codeRow: 9, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-19": { name: "\u4EBA\u5DE5\u667A\u80FD(\u81EA\u5F3A\u73ED)", group: "108", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "038", codeRow: 10, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-23": { name: "\u8BA1\u7B97\u673A\u7C7B(\u8BA1\u7B97\u673A\u5B66\u9662)", group: "108", type: "\u666E\u901A\u7C7B", seats: 29, subjects: "\u7269\u7406+\u5316\u5B66", code: "039", codeRow: 11, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-24": { name: "\u4EBA\u5DE5\u667A\u80FD", group: "108", type: "\u666E\u901A\u7C7B", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "040", codeRow: 12, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-30": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED(\u667A\u6167\u80FD\u6E90\u4E0E\u667A\u80FD\u5236\u9020\u7C7B)", group: "109", type: "\u666E\u901A\u7C7B", seats: 10, subjects: "\u7269\u7406+\u5316\u5B66", code: "041", codeRow: 13, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-25": { name: "\u5BFC\u822A\u5DE5\u7A0B(\u667A\u80FD\u5BFC\u822A\u521B\u65B0\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "042", codeRow: 14, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-36": { name: "\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316(\u667A\u80FD\u7535\u6C14\u521B\u65B0\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "043", codeRow: 15, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-34": { name: "\u667A\u80FD\u5236\u9020\u5DE5\u7A0B(\u673A\u5668\u4EBA\u4E0E\u667A\u80FD\u673A\u68B0\u8BD5\u9A8C\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "044", codeRow: 16, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-26": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED(\u78B3\u4E2D\u548C\u81EA\u5F3A\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "045", codeRow: 17, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-32": { name: "\u5FAE\u7535\u5B50\u79D1\u5B66\u4E0E\u5DE5\u7A0B(\u96C6\u6210\u7535\u8DEF\u5B66\u9662)", group: "109", type: "\u666E\u901A\u7C7B", seats: 7, subjects: "\u7269\u7406+\u5316\u5B66", code: "046", codeRow: 18, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-28": { name: "\u65F6\u7A7A\u4FE1\u606F\u5DE5\u7A0B", group: "109", type: "\u666E\u901A\u7C7B", seats: 14, subjects: "\u7269\u7406+\u5316\u5B66", code: "047", codeRow: 19, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-38": { name: "\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316", group: "109", type: "\u666E\u901A\u7C7B", seats: 24, subjects: "\u7269\u7406+\u5316\u5B66", code: "048", codeRow: 20, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-27": { name: "\u673A\u5668\u4EBA\u5DE5\u7A0B(\u5177\u8EAB\u673A\u5668\u4EBA\u81EA\u5F3A\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "049", codeRow: 21, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-29": { name: "\u7535\u5B50\u4FE1\u606F\u7C7B(\u521B\u65B0\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "050", codeRow: 22, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-31": { name: "\u7535\u5B50\u4FE1\u606F\u7C7B(\u7535\u5B50\u4FE1\u606F\u5B66\u9662)", group: "109", type: "\u666E\u901A\u7C7B", seats: 27, subjects: "\u7269\u7406+\u5316\u5B66", code: "051", codeRow: 23, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-35": { name: "\u9065\u611F\u79D1\u5B66\u4E0E\u6280\u672F(\u77E5\u5353\u521B\u65B0\u73ED)", group: "109", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "052", codeRow: 24, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-33": { name: "\u9065\u611F\u79D1\u5B66\u4E0E\u6280\u672F", group: "109", type: "\u666E\u901A\u7C7B", seats: 16, subjects: "\u7269\u7406+\u5316\u5B66", code: "053", codeRow: 25, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-37": { name: "\u673A\u5668\u4EBA\u5DE5\u7A0B", group: "109", type: "\u666E\u901A\u7C7B", seats: 8, subjects: "\u7269\u7406+\u5316\u5B66", code: "054", codeRow: 26, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-41": { name: "\u751F\u7269\u79D1\u5B66(\u5F18\u6BC5\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "055", codeRow: 27, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-54": { name: "\u6570\u5B66\u7C7B(\u62D4\u5C16\u8BD5\u9A8C\u73ED\u7FA4)", group: "110", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "056", codeRow: 28, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-52": { name: "\u7269\u7406\u5B66(\u62D4\u5C16\u8BD5\u9A8C\u73ED\u7FA4)", group: "110", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "057", codeRow: 29, years: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "whu-whu-plan-18-2026-da39a3-49": { name: "\u5316\u5B66\u7C7B(\u65B0\u80FD\u6E90\u81EA\u5F3A\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "058", codeRow: 30, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-46": { name: "\u6570\u5B66\u7C7B", group: "110", type: "\u666E\u901A\u7C7B", seats: 9, subjects: "\u7269\u7406+\u5316\u5B66", code: "059", codeRow: 31, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-53": { name: "\u751F\u7269\u79D1\u5B66\u7C7B", group: "110", type: "\u666E\u901A\u7C7B", seats: 11, subjects: "\u7269\u7406+\u5316\u5B66", code: "060", codeRow: 32, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-51": { name: "\u7269\u7406\u5B66\u7C7B", group: "110", type: "\u666E\u901A\u7C7B", seats: 11, subjects: "\u7269\u7406+\u5316\u5B66", code: "061", codeRow: 33, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-47": { name: "\u5316\u5B66\u7C7B", group: "110", type: "\u666E\u901A\u7C7B", seats: 9, subjects: "\u7269\u7406+\u5316\u5B66", code: "062", codeRow: 34, fee: "4500", years: 4 },
    "whu-whu-plan-18-2026-da39a3-45": { name: "\u4E34\u5E8A\u533B\u5B66(5+3\u4E00\u4F53\u5316)", group: "110", type: "\u666E\u901A\u7C7B", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "063", codeRow: 35, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u30025+3\u4E00\u4F53\u5316\uFF0C\u672C\u79D1\u5B66\u5236\u4E94\u5E74\u3002" },
    "whu-whu-plan-18-2026-da39a3-48": { name: "\u53E3\u8154\u533B\u5B66(5+3\u4E00\u4F53\u5316)", group: "110", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "064", codeRow: 36, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u30025+3\u4E00\u4F53\u5316\uFF0C\u672C\u79D1\u5B66\u5236\u4E94\u5E74\u3002" },
    "whu-whu-plan-18-2026-da39a3-40": { name: "\u4E34\u5E8A\u533B\u5B66(5+3\u4E00\u4F53\u5316\u4E2D\u6CD5\u81EA\u5F3A\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "065", codeRow: 37, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u30025+3\u4E00\u4F53\u5316\uFF0C\u672C\u79D1\u5B66\u5236\u4E94\u5E74\u3002" },
    "whu-whu-plan-18-2026-da39a3-44": { name: "\u53E3\u8154\u533B\u5B66(5\u5E74)", group: "110", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "066", codeRow: 38, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002" },
    "whu-whu-plan-18-2026-da39a3-55": { name: "\u4E34\u5E8A\u533B\u5B66(\u5353\u8D8A\u533B\u5E08\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "067", codeRow: 39, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002\u8F85\u52A9\u8868\u6807\u6CE85+X\u57F9\u517B\uFF0C\u672C\u79D1\u5B66\u5236\u4E94\u5E74\u3002" },
    "whu-whu-plan-18-2026-da39a3-43": { name: "\u53E3\u8154\u533B\u5B66(\u5353\u8D8A\u533B\u5E08\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "068", codeRow: 40, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002\u8F85\u52A9\u8868\u6807\u6CE85+X\u57F9\u517B\uFF0C\u672C\u79D1\u5B66\u5236\u4E94\u5E74\u3002" },
    "whu-whu-plan-18-2026-da39a3-50": { name: "\u7406\u79D1\u8BD5\u9A8C\u73ED(\u5F18\u6BC5\u53CC\u5B66\u4F4D\u8BD5\u9A8C\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 7, subjects: "\u7269\u7406+\u5316\u5B66", code: "069", codeRow: 41, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-42": { name: "\u7406\u79D1\u8BD5\u9A8C\u73ED(\u5F18\u6BC5\u5B66\u5802)", group: "110", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "070", codeRow: 42, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-39": { name: "\u5730\u7403\u7269\u7406\u5B66(\u6570\u667A\u5730\u7A7A\u5F18\u6BC5\u73ED)", group: "110", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "071", codeRow: 43, fee: "5850", years: 4 },
    "whu-whu-plan-18-2026-da39a3-73": { name: "\u5730\u7403\u7269\u7406\u5B66(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "211", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "072", codeRow: 44, fee: "88000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002" },
    "whu-whu-plan-18-2026-da39a3-75": { name: "\u673A\u68B0\u8BBE\u8BA1\u5236\u9020\u53CA\u5176\u81EA\u52A8\u5316(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "211", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 10, subjects: "\u7269\u7406+\u5316\u5B66", code: "073", codeRow: 45, fee: "98000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002" },
    "whu-whu-plan-18-2026-da39a3-70": { name: "\u667A\u6167\u6C34\u5229(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "211", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "074", codeRow: 46, fee: "98000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002" },
    "whu-whu-plan-18-2026-da39a3-71": { name: "\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "211", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "075", codeRow: 47, fee: "115000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002" },
    "whu-whu-plan-18-2026-da39a3-69": { name: "\u7535\u5B50\u4FE1\u606F\u5DE5\u7A0B(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "211", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "076", codeRow: 48, fee: "115000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002" },
    "whu-whu-plan-18-2026-da39a3-72": { name: "\u5EFA\u7B51\u5B66(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "212", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "077", codeRow: 49, fee: "72000", years: 5, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002\u524D4\u5E7472000\u5143/\u5E74\uFF0C\u7B2C5\u5E74\u6309\u82F1\u56FD\u9093\u8FEA\u5927\u5B66\u5F53\u5E74\u76F8\u5173\u4E13\u4E1A\u6536\u8D39\u3002" },
    "whu-whu-plan-18-2026-da39a3-74": { name: "\u836F\u5B66(\u4E2D\u5916\u5408\u4F5C\u529E\u5B66)", group: "213", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "078", codeRow: 50, fee: "80000", years: 4, notice: "\u4E2D\u5916\u5408\u4F5C\u9879\u76EE\u4EC5\u5F55\u53D6\u660E\u786E\u586B\u62A5\u672C\u4E13\u4E1A\u7684\u8003\u751F\u3002\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002\u4E0E\u65B0\u897F\u5170\u5965\u514B\u5170\u5927\u5B66\u5408\u4F5C\uFF0C3+1 \u57F9\u517B\u3002\u5165\u5B66\u540E\u7B2C\u4E00\u5916\u8BED\u4E3A\u82F1\u8BED\u3002\u524D3\u5E7480000\u5143/\u5E74\uFF0C\u7B2C4\u5E74\u6309\u65B0\u897F\u5170\u5965\u514B\u5170\u5927\u5B66\u5F53\u5E74\u76F8\u5173\u4E13\u4E1A\u6536\u8D39\u3002" },
    "whu-whu-plan-18-2026-da39a3-59": { name: "\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528", group: "317", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 5, subjects: "\u7269\u7406", code: "080", codeRow: 51, fee: "4500", years: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-63": { name: "\u5DE5\u5546\u7BA1\u7406\u7C7B", group: "317", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 6, subjects: "\u7269\u7406", code: "081", codeRow: 52, fee: "5850", years: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-58": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED(\u6570\u667A\u5EFA\u7EF4\u4E0E\u8F6F\u4EF6\u7C7B)", group: "318", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 7, subjects: "\u7269\u7406+\u5316\u5B66", code: "082", codeRow: 53, fee: "4500", years: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-61": { name: "\u667A\u6167\u6C34\u5229(\u73B0\u4EE3\u5316\u6C34\u7F51\u65B9\u5411)", group: "318", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "083", codeRow: 54, fee: "4500", years: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-60": { name: "\u836F\u5B66\u7C7B(\u79D1\u6280\u83C1\u82F1\u73ED)", group: "318", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "084", codeRow: 55, fee: "4500", years: 4, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-62": { name: "\u65F6\u7A7A\u4FE1\u606F\u5DE5\u7A0B", group: "318", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 9, subjects: "\u7269\u7406+\u5316\u5B66", code: "085", codeRow: 56, fee: "4500", years: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "whu-whu-plan-18-2026-da39a3-68": { name: "\u65B0\u95FB\u4F20\u64AD\u5B66\u7C7B(\u56FD\u9645\u4F20\u64AD\u3001\u667A\u80FD\u4F20\u64AD\u8BD5\u9A8C\u73ED)", group: "V14", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406", code: "087", codeRow: 57, fee: "5850", years: 4, notice: "\u9AD8\u6821\u4E13\u9879\u53E6\u6838\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "whu-whu-plan-18-2026-da39a3-66": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED(\u6570\u667A\u5EFA\u7EF4\u4E0E\u8F6F\u4EF6\u7C7B)", group: "V15", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "088", codeRow: 58, fee: "4500", years: 4, notice: "\u9AD8\u6821\u4E13\u9879\u53E6\u6838\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "whu-whu-plan-18-2026-da39a3-65": { name: "\u667A\u6167\u6C34\u5229(\u73B0\u4EE3\u5316\u6C34\u7F51\u65B9\u5411)", group: "V15", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "089", codeRow: 59, fee: "4500", years: 4, notice: "\u9AD8\u6821\u4E13\u9879\u53E6\u6838\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "whu-whu-plan-18-2026-da39a3-64": { name: "\u65F6\u7A7A\u4FE1\u606F\u5DE5\u7A0B", group: "V15", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "090", codeRow: 60, fee: "4500", years: 4, notice: "\u9AD8\u6821\u4E13\u9879\u53E6\u6838\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "whu-whu-plan-18-2026-da39a3-67": { name: "\u4E34\u5E8A\u533B\u5B66(5\u5E74)", group: "V15", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "091", codeRow: 61, fee: "5850", years: 5, notice: "\u8272\u5F31\u3001\u8272\u76F2\u4E0D\u5F55\u3002\u9AD8\u6821\u4E13\u9879\u53E6\u6838\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "scut-hn-26-022": { name: "\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528", group: "111", type: "\u666E\u901A\u7C7B", seats: 6, subjects: "\u7269\u7406+\u4E0D\u9650", code: "022", codeRow: 2, durationRef: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "scut-hn-26-023": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08AI\u5148\u8FDB\u6280\u672F\u62D4\u5C16\u73ED\uFF09\uFF08\u542B\u8BA1\u7B97\u673A\u79D1\u5B66\u4E0E\u6280\u672F\uFF08\u62D4\u5C16\u57FA\u5730\u73ED\uFF09\u3001\u4FE1\u606F\u5DE5\u7A0B\uFF08\u62D4\u5C16\u73ED\uFF09\u3001\u81EA\u52A8\u5316\uFF08\u62D4\u5C16\u73ED\uFF09\uFF09", group: "112", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "023", codeRow: 3, fee: "6850" },
    "scut-hn-26-024": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u9A90\u9AA5\u73ED\uFF09\uFF08\u542B\u8BA1\u7B97\u673A\u79D1\u5B66\u4E0E\u6280\u672F\uFF08\u7B49\u666E\u901A\u7C7B\u7406\u5DE5\u79D1\u4E13\u4E1A\uFF09\uFF09", group: "112", type: "\u666E\u901A\u7C7B", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "024", codeRow: 4, fee: "6850" },
    "scut-hn-26-025": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08AI\u4E0E\u4F4E\u7A7A\u6280\u672F\uFF09\uFF08\u542B\u667A\u80FD\u79D1\u5B66\u4E0E\u6280\u672F\u3001\u4F4E\u7A7A\u6280\u672F\u4E0E\u5DE5\u7A0B\uFF09", group: "113", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "025", codeRow: 5, fee: "6850", durationRef: 4 },
    "scut-hn-26-026": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u5148\u8FDB\u6750\u6599\uFF09\uFF08\u542B\u9AD8\u5206\u5B50\u6750\u6599\u4E0E\u5DE5\u7A0B\u3001\u6750\u6599\u79D1\u5B66\u4E0E\u5DE5\u7A0B\u3001\u529F\u80FD\u6750\u6599\u3001\u751F\u7269\u6750\u6599\uFF09", group: "113", type: "\u666E\u901A\u7C7B", seats: 8, subjects: "\u7269\u7406+\u5316\u5B66", code: "026", codeRow: 6, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002" },
    "scut-hn-26-027": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u6167\u5316\u5DE5\u4E0E\u4F4E\u78B3\u5DE5\u7A0B\uFF09\uFF08\u542B\u5E94\u7528\u5316\u5B66\u3001\u5316\u5B66\u5DE5\u7A0B\u4E0E\u5DE5\u827A\u3001\u80FD\u6E90\u5316\u5B66\u5DE5\u7A0B\u3001\u5236\u836F\u5DE5\u7A0B\u3001\u8F7B\u5316\u5DE5\u7A0B\u3001\u73AF\u5883\u5DE5\u7A0B\uFF09", group: "113", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "027", codeRow: 7, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002" },
    "scut-hn-26-028": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u80FD\u4EA4\u901A\u4E0E\u6570\u5B57\u5EFA\u9020\uFF09\uFF08\u542B\u667A\u6167\u4EA4\u901A\u3001\u667A\u80FD\u5EFA\u9020\u3001\u571F\u6728\u5DE5\u7A0B\u3001\u6C34\u52A1\u5DE5\u7A0B\u3001\u5DE5\u7A0B\u529B\u5B66\u3001\u8239\u8236\u4E0E\u6D77\u6D0B\u5DE5\u7A0B\uFF09", group: "113", type: "\u666E\u901A\u7C7B", seats: 10, subjects: "\u7269\u7406+\u5316\u5B66", code: "028", codeRow: 8, fee: "6850", durationRef: 4 },
    "scut-hn-26-029": { name: "\u7535\u5B50\u79D1\u5B66\u4E0E\u6280\u672F", group: "113", type: "\u666E\u901A\u7C7B", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "029", codeRow: 9, fee: "6850", durationRef: 4 },
    "scut-hn-26-030": { name: "\u4FE1\u606F\u5DE5\u7A0B", group: "113", type: "\u666E\u901A\u7C7B", seats: 10, subjects: "\u7269\u7406+\u5316\u5B66", code: "030", codeRow: 10, fee: "6850", durationRef: 4 },
    "scut-hn-26-031": { name: "\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316", group: "113", type: "\u666E\u901A\u7C7B", seats: 12, subjects: "\u7269\u7406+\u5316\u5B66", code: "031", codeRow: 11, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002" },
    "scut-hn-26-032": { name: "\u91D1\u878D\u79D1\u6280", group: "114", type: "\u666E\u901A\u7C7B", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "032", codeRow: 12, durationRef: 4, notice: "\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "scut-hn-26-033": { name: "\u81EA\u52A8\u5316\uFF08\u201C\u81EA\u52A8\u5316+\u5DE5\u5546\u7BA1\u7406\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "114", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "033", codeRow: 13, fee: "6850", durationRef: 4 },
    "scut-hn-26-034": { name: "\u57CE\u4E61\u89C4\u5212\uFF08\u201C\u57CE\u4E61\u89C4\u5212+\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "114", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "034", codeRow: 14, fee: "6850", durationRef: 4 },
    "scut-hn-26-035": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u7406\u5DE5\u4EA4\u53C9\u521B\u65B0\u73ED\uFF09\uFF08\u542B\u5E94\u7528\u5316\u5B66\uFF08\u62D4\u5C16\u57FA\u5730\u73ED\uFF09\u3001\u5E94\u7528\u7269\u7406\u5B66\uFF08\u4E25\u6D4E\u6148\u82F1\u624D\u73ED\uFF09\u3001\u5DE5\u7A0B\u529B\u5B66\uFF08\u521B\u65B0\u73ED\uFF09\uFF09", group: "114", type: "\u666E\u901A\u7C7B", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "035", codeRow: 15, fee: "6850" },
    "scut-hn-26-036": { name: "\u7269\u7406\u5B66\u7C7B\uFF08\u542B\u5E94\u7528\u7269\u7406\u5B66\u3001\u5149\u7535\u4FE1\u606F\u79D1\u5B66\u4E0E\u5DE5\u7A0B\uFF09", group: "114", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "036", codeRow: 16, fee: "6850", durationRef: 4 },
    "scut-hn-26-037": { name: "\u80FD\u6E90\u4E0E\u52A8\u529B\u5DE5\u7A0B", group: "114", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "037", codeRow: 17, fee: "6850", durationRef: 4 },
    "scut-hn-26-038": { name: "\u81EA\u52A8\u5316", group: "114", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "038", codeRow: 18, fee: "6850", durationRef: 4 },
    "scut-hn-26-039": { name: "\u8F6F\u4EF6\u5DE5\u7A0B", group: "114", type: "\u666E\u901A\u7C7B", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "039", codeRow: 19, fee: "6850", durationRef: 4, notice: "\u7B2C\u4E00\u3001\u4E8C\u5B66\u5E746850\u5143/\u5E74\uFF0C\u7B2C\u4E09\u3001\u56DB\u5B66\u5E7416000\u5143/\u5E74\u3002" },
    "scut-hn-26-040": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u5353\u8D8A\u4EBA\u624D\u73ED\uFF09\uFF08\u542B\u7535\u6C14\u5DE5\u7A0B\u53CA\u5176\u81EA\u52A8\u5316\uFF08\u5353\u8D8A\u73ED\uFF09\u3001\u80FD\u6E90\u4E0E\u52A8\u529B\u5DE5\u7A0B\uFF08\u4F4E\u78B3\u4E0E\u667A\u6167\u80FD\u6E90\u5353\u8D8A\u73ED\uFF09\u3001\u8F6F\u4EF6\u5DE5\u7A0B\uFF08\u5353\u8D8A\u73ED\uFF09\u3001\u8F6F\u4EF6\u5DE5\u7A0B\uFF08\u5DE5\u8F6F\u5353\u8D8A\u73ED\uFF09\u3001\u7535\u5B50\u79D1\u5B66\u4E0E\u6280\u672F\uFF08\u5353\u8D8A\u73ED\uFF09\u3001\u98DF\u54C1\u79D1\u5B66\u4E0E\u5DE5\u7A0B\uFF08\u672A\u6765\u98DF\u54C1\u5353\u8D8A\u73ED\uFF09\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "040", codeRow: 20, fee: "6850", notice: "\u5176\u4E2D\u8F6F\u4EF6\u5DE5\u7A0B\u65B9\u5411\u7B2C\u4E00\u3001\u4E8C\u5B66\u5E746850\u5143/\u5E74\uFF0C\u7B2C\u4E09\u3001\u56DB\u5B66\u5E7416000\u5143/\u5E74\u3002" },
    "scut-hn-26-041": { name: "\u98DF\u54C1\u79D1\u5B66\u4E0E\u5DE5\u7A0B\uFF08\u201C\u98DF\u54C1\u79D1\u5B66\u4E0E\u5DE5\u7A0B+\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "041", codeRow: 21, fee: "6850", durationRef: 4 },
    "scut-hn-26-042": { name: "\u5316\u5B66\u5DE5\u7A0B\u4E0E\u5DE5\u827A\uFF08\u201C\u5316\u5B66\u5DE5\u7A0B\u4E0E\u5DE5\u827A+\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "042", codeRow: 22, fee: "6850", durationRef: 4 },
    "scut-hn-26-043": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u80FD\u88C5\u5907\u4E0E\u5148\u8FDB\u5236\u9020\uFF09\uFF08\u542B\u673A\u68B0\u5DE5\u7A0B\u3001\u673A\u68B0\u7535\u5B50\u5DE5\u7A0B\u3001\u667A\u80FD\u8F66\u8F86\u5DE5\u7A0B\u3001\u5DE5\u4E1A\u8BBE\u8BA1\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 16, subjects: "\u7269\u7406+\u5316\u5B66", code: "043", codeRow: 23, fee: "6850", durationRef: 4 },
    "scut-hn-26-044": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u751F\u547D\u79D1\u5B66\u4E0E\u5065\u5EB7\u5DE5\u7A0B\uFF09\uFF08\u542B\u98DF\u54C1\u79D1\u5B66\u4E0E\u5DE5\u7A0B\u3001\u98DF\u54C1\u8D28\u91CF\u4E0E\u5B89\u5168\u3001\u751F\u7269\u5DE5\u7A0B\u3001\u751F\u7269\u5236\u836F\u3001\u751F\u7269\u6280\u672F\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "044", codeRow: 24, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002" },
    "scut-hn-26-045": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u9662\u58EB\u7279\u8272\u73ED\uFF09\uFF08\u542B\u673A\u68B0\u7C7B\uFF08\u9662\u58EB\u7279\u8272\u73ED\uFF09\u3001\u6750\u6599\u7C7B\uFF08\u9662\u58EB\u7279\u8272\u73ED\uFF09\u3001\u5EFA\u7B51\u7C7B\uFF08\u9662\u58EB\u7279\u8272\u73ED\uFF09\u3001\u667A\u80FD\u5EFA\u9020\uFF08\u9662\u58EB\u7279\u8272\u73ED\uFF09\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "045", codeRow: 25, fee: "6850" },
    "scut-hn-26-046": { name: "\u6570\u5B66\u7C7B\uFF08\u542B\u6570\u5B66\u4E0E\u5E94\u7528\u6570\u5B66\u3001\u4FE1\u606F\u4E0E\u8BA1\u7B97\u79D1\u5B66\u3001\u7EDF\u8BA1\u5B66\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66", code: "046", codeRow: 26, fee: "6850", durationRef: 4 },
    "scut-hn-26-047": { name: "\u8BA1\u7B97\u673A\u7C7B\uFF08\u542B\u8BA1\u7B97\u673A\u79D1\u5B66\u4E0E\u6280\u672F\u3001\u4FE1\u606F\u5B89\u5168\uFF09", group: "115", type: "\u666E\u901A\u7C7B", seats: 8, subjects: "\u7269\u7406+\u5316\u5B66", code: "047", codeRow: 27, fee: "6850", durationRef: 4 },
    "scut-hn-26-048": { name: "\u5DE5\u4E1A\u8BBE\u8BA1\uFF08\u4E2D\u5916\u5408\u4F5C\u529E\u5B66\uFF09", group: "216", type: "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66", seats: 5, subjects: "\u7269\u7406+\u5316\u5B66", code: "048", codeRow: 28, fee: "68000", years: 4, notice: "\u4E0E\u65E5\u672C\u5343\u53F6\u5927\u5B66\u5408\u4F5C\uFF0C4+0 \u57F9\u517B\u3002\u4EC5\u5F55\u53D6\u586B\u62A5\u672C\u4E13\u4E1A\u5FD7\u613F\u7684\u8003\u751F\uFF0C\u5165\u5B66\u540E\u4E0D\u53EF\u8F6C\u4E13\u4E1A\u3002\u6821\u65B9\u63D0\u9192\u975E\u82F1\u8BED\u8BED\u79CD\u8003\u751F\u614E\u62A5\u3002" },
    "scut-hn-26-049": { name: "\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 5, subjects: "\u7269\u7406+\u4E0D\u9650", code: "049", codeRow: 29, durationRef: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "scut-hn-26-050": { name: "\u73AF\u5883\u5DE5\u7A0B\uFF08\u201C\u73AF\u5883\u5DE5\u7A0B+\u5DE5\u5546\u7BA1\u7406\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "050", codeRow: 30, fee: "6850", durationRef: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-051": { name: "\u57CE\u4E61\u89C4\u5212\uFF08\u201C\u57CE\u4E61\u89C4\u5212+\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "051", codeRow: 31, fee: "6850", durationRef: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-052": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u6167\u5316\u5DE5\u4E0E\u4F4E\u78B3\u5DE5\u7A0B\uFF09\uFF08\u542B\u5E94\u7528\u5316\u5B66\u3001\u5316\u5B66\u5DE5\u7A0B\u4E0E\u5DE5\u827A\u3001\u80FD\u6E90\u5316\u5B66\u5DE5\u7A0B\u3001\u5236\u836F\u5DE5\u7A0B\u3001\u8F7B\u5316\u5DE5\u7A0B\u3001\u73AF\u5883\u5DE5\u7A0B\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "052", codeRow: 32, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-053": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u80FD\u4EA4\u901A\u4E0E\u6570\u5B57\u5EFA\u9020\uFF09\uFF08\u542B\u667A\u6167\u4EA4\u901A\u3001\u667A\u80FD\u5EFA\u9020\u3001\u571F\u6728\u5DE5\u7A0B\u3001\u6C34\u52A1\u5DE5\u7A0B\u3001\u5DE5\u7A0B\u529B\u5B66\u3001\u8239\u8236\u4E0E\u6D77\u6D0B\u5DE5\u7A0B\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "053", codeRow: 33, fee: "6850", durationRef: 4, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-054": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u751F\u547D\u79D1\u5B66\u4E0E\u5065\u5EB7\u5DE5\u7A0B\uFF09\uFF08\u542B\u98DF\u54C1\u79D1\u5B66\u4E0E\u5DE5\u7A0B\u3001\u98DF\u54C1\u8D28\u91CF\u4E0E\u5B89\u5168\u3001\u751F\u7269\u5DE5\u7A0B\u3001\u751F\u7269\u5236\u836F\u3001\u751F\u7269\u6280\u672F\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 4, subjects: "\u7269\u7406+\u5316\u5B66", code: "054", codeRow: 34, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-055": { name: "\u5EFA\u7B51\u7C7B\uFF08\u542B\u5EFA\u7B51\u5B66\u3001\u57CE\u4E61\u89C4\u5212\uFF09", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "055", codeRow: 35, fee: "6850", notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-056": { name: "\u4E34\u5E8A\u533B\u5B66\u7C7B\uFF08\u542B\u4E34\u5E8A\u533B\u5B66\u3001\u533B\u5B66\u5F71\u50CF\u5B66)", group: "320", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "056", codeRow: 36, fee: "7660", durationRef: 5, notice: "\u4E0D\u5F55\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002" },
    "scut-hn-26-057": { name: "\u5927\u6570\u636E\u7BA1\u7406\u4E0E\u5E94\u7528", group: "V17", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u4E0D\u9650", code: "057", codeRow: 37, durationRef: 4, notice: "\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002\u6682\u672A\u6838\u5B9E\u8BE5\u65B9\u5411\u7684\u6821\u65B9\u6536\u8D39\u6807\u51C6\u3002" },
    "scut-hn-26-058": { name: "\u8F7B\u5316\u5DE5\u7A0B\uFF08\u201C\u8F7B\u5316\u5DE5\u7A0B+\u5DE5\u5546\u7BA1\u7406\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "V18", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "058", codeRow: 38, fee: "6850", durationRef: 4, notice: "\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "scut-hn-26-059": { name: "\u73AF\u5883\u5DE5\u7A0B\uFF08\u201C\u73AF\u5883\u5DE5\u7A0B+\u5DE5\u5546\u7BA1\u7406\u201D\u53CC\u5B66\u58EB\u5B66\u4F4D\u590D\u5408\u578B\u4EBA\u624D\u57F9\u517B\u9879\u76EE\uFF09", group: "V18", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "059", codeRow: 39, fee: "6850", durationRef: 4, notice: "\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "scut-hn-26-060": { name: "\u5DE5\u79D1\u8BD5\u9A8C\u73ED\uFF08\u667A\u6167\u5316\u5DE5\u4E0E\u4F4E\u78B3\u5DE5\u7A0B\uFF09\uFF08\u542B\u5E94\u7528\u5316\u5B66\u3001\u5316\u5B66\u5DE5\u7A0B\u4E0E\u5DE5\u827A\u3001\u80FD\u6E90\u5316\u5B66\u5DE5\u7A0B\u3001\u5236\u836F\u5DE5\u7A0B\u3001\u8F7B\u5316\u5DE5\u7A0B\u3001\u73AF\u5883\u5DE5\u7A0B\uFF09", group: "V18", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66", code: "060", codeRow: 40, fee: "6850", durationRef: 4, notice: "\u4E0D\u5F55\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "scut-hn-26-061": { name: "\u5EFA\u7B51\u7C7B\uFF08\u542B\u5EFA\u7B51\u5B66\u3001\u57CE\u4E61\u89C4\u5212\uFF09", group: "V18", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66", code: "061", codeRow: 41, fee: "6850", notice: "\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "scut-hn-26-062": { name: "\u4E34\u5E8A\u533B\u5B66\u7C7B\uFF08\u542B\u4E34\u5E8A\u533B\u5B66\u3001\u533B\u5B66\u5F71\u50CF\u5B66)", group: "V18", type: "\u9AD8\u6821\u4E13\u9879\u8BA1\u5212", seats: 1, subjects: "\u7269\u7406+\u5316\u5B66", code: "062", codeRow: 42, fee: "7660", durationRef: 5, notice: "\u4E0D\u5F55\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u3002\u53E6\u6838\u9AD8\u6821\u4E13\u9879\u8D44\u683C\u5E76\u987B\u8FBE\u7279\u6B8A\u7C7B\u578B\u63A7\u5236\u7EBF\u3002" },
    "csu-special-6a2cbb7364c224b55278da65": { name: "\u9EBB\u9189\u5B66", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 3, subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269", code: "113", codeRow: 85, fee: "7800", years: 5, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u4E0D\u5F55\u3002" },
    "csu-special-6a2cbb7364c224b55278da64": { name: "\u7CBE\u795E\u533B\u5B66", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269", code: "114", codeRow: 86, fee: "7800", years: 5, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u4E0D\u5F55\u3002" },
    "csu-special-6a2cbb7364c224b55278da66": { name: "\u9884\u9632\u533B\u5B66", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 6, subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269", code: "115", codeRow: 87, fee: "7800", years: 5, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u6821\u65B9\u7AE0\u7A0B\u7B2C 21 \u6761\u7684\u5217\u4E3E\u672A\u5355\u5217\u9884\u9632\u533B\u5B66\uFF0C\u5177\u4F53\u4F53\u68C0\u8981\u6C42\u5E94\u53E6\u6838\u3002" },
    "csu-special-6a2cbb7364c224b55278da68": { name: "\u4E34\u5E8A\u836F\u5B66", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269", code: "116", codeRow: 88, fee: "7800", years: 5, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u4E0D\u5F55\u3002" },
    "csu-special-6a2cbb7364c224b55278da67": { name: "\u6CD5\u533B\u5B66", group: "319", type: "\u56FD\u5BB6\u4E13\u9879\u8BA1\u5212", seats: 2, subjects: "\u7269\u7406+\u5316\u5B66+\u751F\u7269", code: "117", codeRow: 89, fee: "7800", years: 5, notice: "\u56FD\u5BB6\u4E13\u9879\u8D44\u683C\u53E6\u6838\u3002\u8272\u5F31\u3001\u8272\u76F2\u53CA\u7AE0\u7A0B\u6240\u5217\u5355\u8272\u8BC6\u522B\u4E0D\u5168\u8005\u4E0D\u5F55\u3002" }
  };

  // src/modules/admissions/domain/major-facts.ts
  function sources(p, row) {
    const code = (url) => ({ title: "\u6E56\u5357\u4E13\u4E1A\u4EE3\u53F7\u8F85\u52A9\u8868\uFF08\u7B2C\u4E09\u65B9\uFF09\u7B2C " + row.codeRow + " \u884C", url });
    const list = [];
    if (p.sourceId === "root-whu-plan") {
      list.push(
        code("http://www.555edu.com/school-2066-1-140/1281520.html"),
        { title: "\u6B66\u6C49\u5927\u5B66 2026 \u5E74\u6536\u8D39\u76EE\u5F55\u7B2C 1\u30012 \u9875", url: "https://info.whu.edu.cn/info/1576/299383.htm" },
        { title: "\u6B66\u6C49\u5927\u5B66\u62DB\u751F\u7AE0\u7A0B\u7B2C 14\u300115\u300119\u300120\u300122 \u6761", url: "https://aoff.whu.edu.cn/info/1067/26992.htm" }
      );
      if (row.code === "078") list.push({ title: "\u6B66\u6C49\u5927\u5B66 \xB7 \u836F\u5B66\u8054\u5408\u57F9\u517B", url: "https://news.whu.edu.cn/info/1006/503077.htm" });
    } else if (p.sourceId === "scut-hn-26") {
      list.push(
        code("http://www.555edu.com/school-1512-1-140/1281083.html"),
        { title: "\u534E\u5357\u7406\u5DE5\u5927\u5B66\u6559\u80B2\u6536\u8D39\u516C\u793A\u7B2C 1 \u9875", url: "https://xxgk.scut.edu.cn/2026/0724/c51a49401/page.htm" },
        { title: "\u534E\u5357\u7406\u5DE5\u5927\u5B66\u62DB\u751F\u7AE0\u7A0B\u7B2C 13\u300115\u300119\u300120\u300123 \u6761", url: "https://admission.scut.edu.cn/2026/0528/c30767a628133/page.htm" }
      );
      if (row.code === "048") list.push({ title: "\u534E\u5357\u7406\u5DE5\u5927\u5B66\u8BBE\u8BA1\u5B66\u9662 \xB7 \u5DE5\u4E1A\u8BBE\u8BA1", url: "https://www2.scut.edu.cn/design/gysjwzwhzbxw/list.htm" });
      if (row.durationRef) list.push(
        { title: "\u540C\u540D\u9879\u76EE\u5B66\u5236\u53C2\u8003\uFF08\u8054\u62DB\uFF09", url: "https://admission.scut.edu.cn/2026/0518/c30830a627157/page.htm" },
        { title: "\u540C\u540D\u9879\u76EE\u5B66\u5236\u53C2\u8003\uFF08\u6FB3\u62DB\uFF09", url: "https://admission.scut.edu.cn/2026/0507/c30767a626261/page.htm" }
      );
    } else {
      list.push(
        code("http://www.555edu.com/school-2053-1-140/1281723.html"),
        { title: "\u4E2D\u5357\u5927\u5B66 2026 \u7EA7\u5B66\u8D39\u6807\u51C6\u7B2C 2 \u9875", url: "https://xxgk.csu.edu.cn/info/1049/5513.htm" },
        { title: "\u4E2D\u5357\u5927\u5B66\u62DB\u751F\u7AE0\u7A0B\u7B2C 21 \u6761", url: "https://zhaosheng.csu.edu.cn/info/1218/2622.htm" }
      );
    }
    return list;
  }
  function verified2(p) {
    if (p.province !== "\u6E56\u5357" || p.year !== 2026 || p.category !== "\u7269\u7406\u7C7B" || p.type !== "plan" || p.level !== "major" || !p.id || !Object.hasOwn(details, p.id)) return;
    const r = details[p.id];
    if (r.name !== p.majorName || r.seats !== p.planCount || r.group !== p.groupCode || r.subjects !== p.subjectRequirements || r.type !== p.admissionType) return;
    if (p.id.startsWith("whu-whu-plan-18-2026-") && p.schoolName === "\u6B66\u6C49\u5927\u5B66" && p.schoolCode === "10486" && p.batch === "\u672C\u79D1\u6279\uFF08\u666E\u901A\uFF09" && p.sourceId === "root-whu-plan") return r;
    if (p.batch !== "\u672C\u79D1\u6279" || p.majorCode !== r.code) return;
    if (p.id.startsWith("scut-hn-26-") && p.schoolName === "\u534E\u5357\u7406\u5DE5\u5927\u5B66" && p.sourceId === "scut-hn-26") return r;
    if (p.id.startsWith("csu-special-") && p.schoolName === "\u4E2D\u5357\u5927\u5B66" && p.sourceId === "csu-hn-special-26") return r;
  }
  var durations = { "\u4E09\u5E74": "3\u5E74", "\u56DB\u5E74": "4\u5E74", "\u4E94\u5E74": "5\u5E74", "\u516D\u5E74": "6\u5E74", "\u516B\u5E74": "8\u5E74" };
  function majorFacts(p) {
    const ref = verified2(p);
    const raw = String(p.studyLength || p.duration || p.text?.match(/学制[：:\s]*([三四五六八3-8]年)/)?.[1] || "").trim();
    const length = Object.hasOwn(durations, raw) ? durations[raw] : raw;
    const years = ref?.years || ref?.durationRef;
    const fee = String(p.tuition || "").trim(), code = String(p.applicationMajorCode || "").trim();
    const conflict = !!ref && (!!fee && !!ref.fee && fee !== ref.fee || !!code && code !== ref.code || !!length && !!ref.years && length !== ref.years + "\u5E74");
    return {
      duration: conflict ? "" : length || (years ? years + "\u5E74" : ""),
      durationRef: !!ref?.durationRef && !length,
      fee: conflict ? "" : fee || ref?.fee || "",
      code: conflict ? "" : code || ref?.code || "",
      notice: conflict ? "\u4E13\u4E1A\u4EE3\u53F7\u3001\u5B66\u5236\u6216\u6536\u8D39\u8D44\u6599\u6709\u5DEE\u5F02\uFF0C\u8BF7\u6838\u5BF9\u539F\u8868\u3002" : ref?.notice || p.notice || "",
      sources: ref ? sources(p, ref) : [],
      auxiliary: !!ref,
      conflict
    };
  }

  // src/modules/admissions/domain/major-selection.ts
  var hunanGroup = (profile, code) => profile.province === "\u6E56\u5357" && profile.year === "2026" && !!code.trim();
  function toggleSlot(current, key, limit) {
    const slots = [...current];
    const index = slots.indexOf(key);
    if (index >= 0) {
      slots[index] = null;
      while (slots.at(-1) === null) slots.pop();
    } else if (slots.filter(Boolean).length < limit) {
      const gap = slots.indexOf(null);
      slots[gap < 0 ? slots.length : gap] = key;
    }
    return slots;
  }
  function sameGroup(a, b) {
    return a.schoolId === b.schoolId && (a.groupCode || "").trim() === (b.groupCode || "").trim();
  }
  function planLimit(profile, entries, target) {
    if (entries.length > 200) return "\u5355\u4E2A\u610F\u5411\u65B9\u6848\u6700\u591A\u6574\u7406 200 \u9879\uFF0C\u8BF7\u5EFA\u7ACB\u53E6\u4E00\u4E2A\u65B9\u6848\u3002";
    if (hunanGroup(profile, target.groupCode)) {
      const numbered = entries.filter((e) => e.groupCode?.trim());
      const groupIds = new Set(numbered.map((e) => JSON.stringify([e.schoolId, e.groupCode.trim()])));
      if (groupIds.size > 45) return "\u6E56\u5357\u672C\u79D1\u6279\u666E\u901A\u5FD7\u613F\u6700\u591A 45 \u4E2A\u9662\u6821\u4E13\u4E1A\u7EC4\u3002";
      if (numbered.filter((e) => sameGroup(e, target) && !!(e.majorId || e.planId)).length > 6)
        return "\u540C\u4E00\u9662\u6821\u4E13\u4E1A\u7EC4\u6700\u591A\u9009\u62E9 6 \u4E2A\u4E13\u4E1A\uFF0C\u8BF7\u5148\u53D6\u6D88\u4E00\u9879\u3002";
    }
    return "";
  }
  function editGroup(profile, stored, offered, slots, adjustment) {
    const fail = (error2) => ({ error: error2, next: [...stored] });
    const target = offered[0];
    const byId = new Map(offered.map((e) => [e.planId, e]));
    if (!target || byId.size !== offered.length || offered.some((e) => !e.schoolId || !e.planId?.trim() || !e.planMajor?.trim() || !sameGroup(e, target)))
      return fail("\u62DB\u751F\u8BA1\u5212\u672A\u552F\u4E00\u5BF9\u5E94\uFF0C\u8BF7\u6838\u5BF9\u9662\u6821\u3001\u4E13\u4E1A\u548C\u7EC4\u53F7\u3002");
    const ids = slots.filter((s) => s !== null);
    if (new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) return fail("\u9009\u62E9\u4E0E\u5F53\u524D\u4E13\u4E1A\u7EC4\u4E0D\u7B26\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
    const visible = (e) => sameGroup(e, target) && !!e.planId && byId.has(e.planId);
    const previous = stored.filter(visible);
    const original = new Map(previous.map((e) => [e.planId, e]));
    if (original.size !== previous.length) return fail("\u5DF2\u6709\u91CD\u590D\u8BA1\u5212\uFF0C\u8BF7\u5148\u6574\u7406\u5FD7\u613F\u8868\u3002");
    const kept = stored.filter((e) => !visible(e));
    const selected = ids.map((id) => original.get(id) ?? byId.get(id));
    if (selected.some((e) => duplicate(kept, e))) return fail("\u5DF2\u6709\u76F8\u540C\u7684\u624B\u586B\u610F\u5411\uFF0C\u8BF7\u5728\u5FD7\u613F\u8868\u4E2D\u6838\u5BF9\u3002");
    const next = [];
    const retained = new Set(ids.filter((id) => original.has(id)));
    let cursor = 0, remaining = retained.size;
    for (const entry of stored) {
      if (!visible(entry)) {
        next.push(entry);
        continue;
      }
      if (!retained.has(entry.planId)) {
        if (!retained.size && cursor === 0) {
          next.push(...selected);
          cursor = selected.length;
        }
        continue;
      }
      while (cursor < selected.length && !original.has(ids[cursor])) next.push(selected[cursor++]);
      next.push(selected[cursor++]);
      if (--remaining === 0) {
        next.push(...selected.slice(cursor));
        cursor = selected.length;
      }
    }
    next.push(...selected.slice(cursor));
    const error = planLimit(profile, next, target);
    if (error && selected.length >= previous.length) return fail(error);
    return { error: "", next: next.map((e) => {
      if (!hunanGroup(profile, target.groupCode) || !e.planId || !sameGroup(e, target)) return e;
      const copy = { ...e };
      if (adjustment) copy.adjustment = adjustment;
      else delete copy.adjustment;
      return copy;
    }) };
  }
  var positive = (v) => Number.isSafeInteger(v) && v > 0 ? v : null;
  function majorYear(plan, year, history, current, myRank, myScore) {
    const rows = history.filter((r) => !r.batch || !plan.batch || r.batch === plan.batch);
    const scores = majorHistory(rows, plan, year);
    const match = scores.length === 1 ? scores[0] : void 0;
    const plans = rows.filter((r) => r.type === "plan" && r.level === "major" && year < plan.year && r.year === year && r.province === plan.province && r.category === plan.category && r.schoolName === plan.schoolName && r.majorName === plan.majorName && r.admissionType === plan.admissionType && (!r.schoolCode || !plan.schoolCode || r.schoolCode === plan.schoolCode));
    const rank = positive(match?.minRank);
    const points = rank === null ? [] : current.filter((r) => r.type === "rank" && r.province === plan.province && r.year === plan.year && r.category === plan.category && r.batch === "\u666E\u901A\u9AD8\u8003" && !r.scoreLabel && !r.isRange && Number.isSafeInteger(r.score) && r.score >= 0 && r.score <= 750 && positive(r.count) && positive(r.cumulative) && r.cumulative >= r.count && rank <= r.cumulative && rank > r.cumulative - r.count);
    const equivalent = points.length === 1 ? points[0].score : null;
    return {
      year,
      seats: plans.length === 1 ? positive(plans[0].planCount) : null,
      score: match?.minScore ?? null,
      rank,
      gap: rank !== null && myRank !== null ? rank - myRank : null,
      equivalent,
      delta: equivalent !== null && myScore !== null ? Number((equivalent - myScore).toFixed(1)) : null
    };
  }

  // src/modules/admissions/web/major-dialog.ts
  var iconPaths = {
    campus: "M2 9h20L12 3 2 9ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18",
    chart: "M4 19V9m6 10V5m6 14v-6m5 6H2M13 9l3-3 2 2 4-5",
    sort: "M3 5h10M3 10h7M3 15h4m10-10v14m-4-4 4 4 4-4",
    search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
    plus: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v10M7 12h10",
    cross: "M5 5l14 14M5 19 19 5",
    right: "M9 5l7 7-7 7"
  };
  var currentYear = (plan) => ({
    year: plan.year,
    seats: plan.planCount ?? null,
    score: null,
    rank: null,
    gap: null,
    equivalent: null,
    delta: null
  });
  function shortSubject(p) {
    const first = p.category.slice(0, 2), req = p.subjectRequirements || "\u5F85\u6838";
    if ([first, first + "+\u4E0D\u9650", "\u4E0D\u9650\u9009\u8003", "\u4E0D\u63D0\u79D1\u76EE\u8981\u6C42", "\u4E0D\u9700\u8981\u9009\u8003\u79D1\u76EE"].includes(req)) return "\u4E0D\u9650";
    return req.replace(/^首选(物理|历史)，再选/, "").replace(/^(物理|历史)[+,]/, "").replace("\u7269\u5316\u5FC5\u9009", "\u5316").replace("\u5316\u5B66", "\u5316").replace("\u751F\u7269", "\u751F").replace("\u601D\u60F3\u653F\u6CBB", "\u653F").replace("\u5730\u7406", "\u5730").replace("+", "\u4E14");
  }
  function title(item) {
    const suffix = item.kind === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66" ? "\u4E2D\u5916\u5408\u4F5C" : item.plan.admissionType?.includes("\u4E13\u9879") ? item.plan.admissionType.replace("\u8BA1\u5212", "") : "";
    return item.plan.schoolName + suffix;
  }
  function openMajorDialog(o) {
    const { host, trigger, groups, stored, profile, signal, popup } = o;
    if (signal.aborted || !host.isConnected || host.querySelector("dialog.md-picker[open]")) return;
    const doc = host.ownerDocument;
    function el(tag, cls = "", text = "") {
      const n = doc.createElement(tag);
      n.className = cls;
      n.textContent = text;
      return n;
    }
    function glyph(name) {
      const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("viewBox", "0 0 24 24");
      const path = doc.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", iconPaths[name]);
      svg.append(path);
      return svg;
    }
    function button(cls, label, action) {
      const b = el("button", cls, label);
      b.type = "button";
      b.onclick = action;
      return b;
    }
    function link(label, url) {
      if (!url || !/^https?:\/\//.test(url)) return el("span", "", "\u6682\u65E0\u539F\u6587\u94FE\u63A5");
      const a = el("a", "", label + " \u2197");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    }
    const box = el("dialog", "md-picker");
    box.setAttribute("aria-label", "\u53EF\u586B\u4E13\u4E1A");
    const head = el("div", "md-head"), schoolRow = el("div", "md-intro"), schoolInfo = el("div", "md-school");
    const controls = el("div", "md-commands"), steer = el("div", "md-searches");
    const back = button("md-close", "", requestClose);
    back.setAttribute("aria-label", "\u5173\u95ED");
    back.append(glyph("cross"));
    const emblem = el("span", "md-seal");
    emblem.setAttribute("aria-hidden", "true");
    emblem.append(glyph("campus"), el("span", "", o.selected.items[0].plan.schoolName.slice(0, 2)));
    const details2 = button("md-outline", "\u9662\u6821\u8BE6\u60C5", () => showSchool(false));
    const stats = button("md-outline", "\u9662\u6821\u5206\u6790", () => showSchool(true));
    details2.prepend(glyph("campus"));
    stats.prepend(glyph("chart"));
    for (const b of [details2, stats]) b.append(glyph("right"));
    const sortLabel = el("label", "md-sort"), sort = el("select");
    sort.setAttribute("aria-label", "\u6392\u5E8F");
    for (const text of ["\u5F55\u53D6\u6982\u7387", "\u62DB\u751F\u4EBA\u6570", "\u6700\u4F4E\u4F4D\u6B21", "\u5B66\u8D39"]) sort.append(el("option", "", text));
    sortLabel.append(glyph("sort"), sort);
    const searchLabel = el("label", "md-find"), search = el("input");
    search.type = "search";
    search.placeholder = "\u8BF7\u8F93\u5165\u4E13\u4E1A\u540D\u79F0";
    search.setAttribute("aria-label", search.placeholder);
    searchLabel.append(search, glyph("search"));
    steer.append(sortLabel, searchLabel);
    controls.append(details2, stats, steer);
    schoolRow.append(emblem, schoolInfo, back, controls);
    const strip = el("div", "md-strip"), tabs = el("div", "md-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "\u9662\u6821\u4E13\u4E1A\u7EC4");
    strip.append(el("span", "md-groups", "\u9662\u6821\n\u4E13\u4E1A\u7EC4"), tabs);
    head.append(schoolRow, strip);
    const body = el("div", "md-body"), list = el("div", "md-list"), notice = el("p", "md-notice"), status = el("div", "md-history");
    body.setAttribute("role", "tabpanel");
    body.tabIndex = 0;
    body.append(notice, list, status);
    const footer = el("div", "md-footer"), feedback = el("div", "md-feedback"), count = el("span", "md-count");
    count.setAttribute("aria-live", "polite");
    const error = el("span", "md-error");
    error.setAttribute("role", "alert");
    const reset = button("md-reset", "\u91CD\u7F6E\u5FD7\u613F", () => {
      initialize();
      update();
    });
    const save = button("md-save", "\u4FDD\u5B58\u5FD7\u613F", submit);
    const adjustLabel = el("label", "md-adjust", "\u4E13\u4E1A\u670D\u4ECE");
    const adjust = el("select");
    adjust.setAttribute("aria-label", "\u4E13\u4E1A\u670D\u4ECE");
    for (const v of ["", "\u670D\u4ECE", "\u4E0D\u670D\u4ECE"]) {
      const option = el("option", "", v || "\u672A\u9009\u62E9");
      option.value = v;
      adjust.append(option);
    }
    adjustLabel.append(adjust);
    feedback.append(count, error);
    footer.append(feedback, adjustLabel, reset, save);
    box.append(head, body, footer);
    host.append(box);
    trigger.setAttribute("aria-expanded", "true");
    let active = o.selected, scope = [], initial = [], slots = [];
    let original = "", others = 0, limit = 200, readonly = "", saving = false, stale = false;
    const buttons = /* @__PURE__ */ new Map();
    const history = /* @__PURE__ */ new Map(), failed = /* @__PURE__ */ new Set();
    const rendered = /* @__PURE__ */ new Map();
    const first = () => active.items[0];
    const plan = () => first().plan;
    const picked = () => slots.filter((s) => s !== null);
    function dirty() {
      return JSON.stringify(initial) !== JSON.stringify(picked()) || picked().length > 0 && adjust.value !== original;
    }
    function initialize() {
      scope = active.items.map(o.asEntry);
      const target = scope[0];
      const related = stored.filter((e) => sameGroup(e, target));
      const offered = new Set(scope.map((e) => e.planId));
      initial = related.filter((e) => e.planId && offered.has(e.planId)).map((e) => e.planId);
      slots = [...initial];
      original = related.find((e) => e.planId && e.adjustment)?.adjustment || "";
      adjust.value = original;
      const grouped2 = hunanGroup(profile, target.groupCode);
      others = target.groupCode ? related.filter((e) => (e.planId || e.majorId) && !offered.has(e.planId)).length : 0;
      limit = grouped2 ? Math.max(0, 6 - others) : 200;
      readonly = active.reference || o.readonly;
      if (!readonly && (offered.size !== scope.length || scope.some((e) => !e.schoolId || !e.planId)))
        readonly = "\u9662\u6821\u6216\u8BA1\u5212\u672A\u552F\u4E00\u5BF9\u5E94\uFF0C\u4EC5\u53EF\u67E5\u770B\uFF0C\u8BF7\u6838\u5BF9\u539F\u8868\u3002";
      error.textContent = "";
    }
    function update() {
      const n = picked().length;
      adjustLabel.hidden = !!readonly || !n || !hunanGroup(profile, plan().groupCode || "");
      reset.disabled = save.disabled = !!readonly || !dirty() || saving || stale;
      adjust.disabled = stale;
      if (stale) error.textContent = "\u5176\u4ED6\u9875\u9762\u7684\u9AD8\u8003\u4FE1\u606F\u6216\u65B9\u6848\u5DF2\u66F4\u65B0\u3002\u5DF2\u4FDD\u7559\u672C\u9875\u9009\u62E9\u4F9B\u6838\u5BF9\uFF0C\u8BF7\u5173\u95ED\u540E\u5237\u65B0\u3002";
      const total = n + others;
      count.textContent = readonly ? "\u4EC5\u4F9B\u67E5\u770B" : total ? "\u5DF2\u9009 " + total + (limit <= 6 ? " / 6" : "") + " \u4E2A\u4E13\u4E1A" : o.newPlan ? "\u9996\u6B21\u4FDD\u5B58\u5C06\u65B0\u5EFA\u6A21\u62DF\u5FD7\u613F\u8868" : "\u4EC5\u4FDD\u5B58\u5F53\u524D\u4E13\u4E1A\u7EC4";
      const proposed = others && !readonly ? editGroup(profile, stored, scope, slots, original) : null;
      const positions = proposed && !proposed.error ? proposed.next.filter((e) => sameGroup(e, scope[0]) && (e.planId || e.majorId)).map((e) => e.planId) : slots;
      for (const [id, b] of buttons) {
        const pos = positions.indexOf(id);
        b.setAttribute("aria-pressed", String(pos >= 0));
        b.disabled = stale || pos < 0 && n >= limit;
        if (pos < 0) b.replaceChildren(glyph("plus"), "\u52A0\u5165\u5FD7\u613F\u8868");
        else b.replaceChildren("\u4E13\u4E1A" + (pos + 1));
      }
      if (!readonly && n >= limit) count.textContent += " \xB7 \u5DF2\u8FBE\u4E0A\u9650";
    }
    function clear() {
      signal.removeEventListener("abort", dispose);
      trigger.setAttribute("aria-expanded", "false");
      if (box.open) box.close();
      box.remove();
    }
    function dispose() {
      clear();
    }
    function leave() {
      clear();
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }
    function submit() {
      if (save.disabled || saving || signal.aborted) return;
      const result = editGroup(profile, stored, scope, slots, adjustLabel.hidden ? original : adjust.value);
      if (result.error) {
        error.textContent = result.error;
        return;
      }
      saving = true;
      update();
      const problem = o.commit(result.next, first());
      if (problem) {
        saving = false;
        error.textContent = problem;
        update();
        return;
      }
      clear();
    }
    function requestClose() {
      if (!dirty() || readonly) {
        leave();
        return;
      }
      const prompt = el("dialog", "md-confirm");
      prompt.setAttribute("aria-label", "\u63D0\u793A");
      const number = new Set(stored.map((e) => JSON.stringify([e.schoolId, e.groupCode])));
      const key = JSON.stringify([scope[0].schoolId, scope[0].groupCode]);
      const index = number.has(key) ? [...number].indexOf(key) + 1 : number.size + 1;
      const cancel = button("md-reset", "\u53D6\u6D88", () => {
        prompt.close();
        if (!stale) leave();
      });
      const ok = button("md-save", stale ? "\u653E\u5F03\u5E76\u5237\u65B0" : "\u786E\u5B9A", () => {
        prompt.close();
        if (stale) leave();
        else submit();
      });
      const actions = el("div");
      actions.append(cancel, ok);
      prompt.append(el("h3", "", "\u63D0\u793A"), el("p", "", stale ? "\u662F\u5426\u653E\u5F03\u672C\u9875\u4FEE\u6539\u5E76\u5237\u65B0\uFF1F" : "\u5FD7\u613F" + index + "\u5DF2\u7ECF\u4FEE\u6539\uFF0C\u662F\u5426\u4FDD\u5B58\uFF1F"), el("small", "", stale ? "\u5176\u4ED6\u9875\u9762\u5DF2\u66F4\u65B0\uFF0C\u65E0\u6CD5\u8986\u76D6\u65B0\u65B9\u6848\u3002" : "\u53D6\u6D88\u5C06\u653E\u5F03\u672C\u7EC4\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\u3002"), actions);
      box.append(prompt);
      prompt.onclose = () => prompt.remove();
      prompt.showModal();
    }
    function showSchool(analysis) {
      const item = first(), p = plan(), school = o.school(item);
      const sub = popup(analysis ? "\u9662\u6821\u5206\u6790" : "\u9662\u6821\u8BE6\u60C5");
      sub.append(el("h4", "", title(item) + " \xB7 " + (p.groupCode ? p.groupCode + " \u7EC4" : "\u672A\u5217\u7EC4\u53F7")));
      if (!analysis) {
        sub.append(
          el("p", "", [school?.province, school?.city, school?.ownership, school?.supervisor].filter(Boolean).join(" / ")),
          el("p", "", [p.province, p.year + " \u5E74", p.category, p.batch, p.admissionType, p.subjectRequirements].filter(Boolean).join(" \xB7 ")),
          link("\u9662\u6821\u62DB\u751F\u5B98\u7F51", school?.admissionsUrl)
        );
      } else {
        sub.append(
          el("p", "", "\u6295\u6863\u7EBF " + (item.line ? item.line.minScore + " \u5206" : "\u6682\u65E0") + " \xB7 \u6211\u7684\u6210\u7EE9 " + (o.score !== null ? o.score + " \u5206" : "\u5F85\u6838") + " \xB7 \u7EC4\u7EBF\u540C\u5206\u672B\u4F4D " + (item.lineRank ? item.lineRank + " \u540D" : "\u6682\u65E0")),
          el("p", "", "\u7EC4\u7EBF\u5206\u6863\u4EC5\u7528\u4E8E\u6A21\u62DF\u3002\u6CA1\u6709\u9010\u4E13\u4E1A\u5F55\u53D6\u6982\u7387\uFF0C\u9ED8\u8BA4\u6309\u5F80\u5E74\u4E13\u4E1A\u6700\u4F4E\u4F4D\u6B21\u4ECE\u5927\u5230\u5C0F\u6392\u5217\uFF0C\u540C\u4F4D\u6B21\u6309\u4E13\u4E1A\u4EE3\u53F7\u6392\u5E8F\u3002")
        );
        const trend = o.compare(item);
        if (trend) sub.append(trend);
      }
      sub.append(o.proof(item));
    }
    function showMajor(item, topic) {
      const sub = popup(topic), p = item.plan, info = o.major(item), extra = majorFacts(p);
      sub.append(el("h4", "", p.majorName), el("p", "", [p.schoolName, p.admissionType, p.subjectRequirements, p.campus].filter(Boolean).join(" \xB7 ")));
      if (topic === "\u4E13\u4E1A\u4F18\u52BF") {
        sub.append(
          el("p", "", [info?.discipline, info?.category, ...info?.keywords || []].filter(Boolean).join(" / ") || "\u8BE5\u65B9\u5411\u6682\u65E0\u5355\u5217\u7684\u4F18\u52BF\u8BC4\u4EF7\u3002"),
          el("p", "", p.text || "\u8BF7\u7ED3\u5408\u5B66\u6821\u516C\u5E03\u7684\u57F9\u517B\u65B9\u6848\u4E86\u89E3\u4E13\u4E1A\u7279\u70B9\u3002")
        );
      } else {
        sub.append(el("p", "", extra.notice || o.warning(p) || "\u6682\u672A\u63D0\u53D6\u8BE5\u4E13\u4E1A\u7684\u5355\u9879\u9650\u5236\uFF0C\u8BF7\u67E5\u9605\u5F53\u5E74\u62DB\u751F\u7AE0\u7A0B\u3002"));
      }
      for (const s of extra.sources) {
        const row = el("p");
        row.append(link(s.title, s.url));
        sub.append(row);
      }
      sub.append(o.proof(item), link("\u62DB\u751F\u5B98\u7F51", o.school(item)?.admissionsUrl));
    }
    function years(item) {
      const p = item.plan, rows = [currentYear(p)];
      for (let y = p.year - 1; y >= Math.max(2024, p.year - 2); y--) {
        const records = history.get(y);
        if (!records) continue;
        const row = majorYear(p, y, records, o.points, o.rank, o.score);
        if (row.seats !== null || row.score !== null) rows.push(row);
      }
      return rows;
    }
    function yearLine(s) {
      const row = el("div", "md-year");
      const difference = (d, high, low, unit) => d === null ? "\u2014" : (d > 0 ? high : d < 0 ? low : "\u76F8\u540C") + (d === 0 ? "" : Math.abs(d) + unit);
      const cells = [
        [String(s.year).slice(-2) + "\u5E74\u62DB\u751F", s.seats !== null ? s.seats + "\u4EBA" : "\u2014"],
        ["\u6700\u4F4E\u5206", s.score !== null ? s.score + "\u5206" : "\u2014"],
        ["\u6700\u4F4E\u4F4D\u6B21", s.rank ? s.rank + "\u540D" : "\u2014"],
        ["\u6BD4\u6211\u4F4D\u6B21", difference(s.gap, "\u9760\u540E", "\u9760\u524D", "\u540D")],
        ["\u7B49\u6548\u5206", s.equivalent !== null ? s.equivalent + "\u5206" : "\u2014"],
        ["\u7B49\u6548\u5206\u5DEE", difference(s.delta, "\u9AD8", "\u4F4E", "\u5206")]
      ];
      for (const [label, value] of cells) {
        const cell = el("span", "", label);
        cell.append(el("b", "", value));
        row.append(cell);
      }
      return row;
    }
    function makeCard(item) {
      const p = item.plan, entry = o.asEntry(item), extra = majorFacts(p);
      const card = el("section", "rec-major md-card"), main = el("div", "md-main"), top = el("div", "md-line");
      const band = el("span", "md-band", active.reference ? "\u4E13\u9879" : item.band);
      band.dataset.tier = active.reference ? "\u4E13\u9879" : item.band;
      const name = button("md-name", "", () => showMajor(item, "\u4E13\u4E1A\u8BE6\u60C5"));
      name.append(el("strong", "", p.majorName), glyph("right"));
      top.append(name);
      const limits = extra.notice || o.warning(p);
      const tags = [item.kind === "\u4E2D\u5916\u5408\u4F5C\u529E\u5B66" ? "\u4E2D\u5916\u5408\u4F5C" : "", ...["\u8272\u76F2", "\u8272\u5F31"].filter((tag) => limits?.includes(tag))].filter(Boolean);
      for (const text of tags) top.append(el("span", "md-tag", text));
      main.append(top);
      const description = [p.campus, p.text?.startsWith("\u542B ") ? p.text.split("\uFF1B")[0] : ""].filter(Boolean).join(" \xB7 ");
      if (description && description !== limits) main.append(el("p", "md-summary", description));
      if (limits) main.append(el("p", "rec-warning", limits));
      const actions = el("div", "md-actions");
      for (const label of ["\u4E13\u4E1A\u4F18\u52BF", "\u7AE0\u7A0B\u89E3\u6790"]) {
        const action = button("md-more", label, () => showMajor(item, label));
        action.append(glyph("right"));
        actions.append(action);
      }
      const old = o.historyButton(item);
      if (old) {
        old.className = "md-more";
        old.append(glyph("right"));
        actions.append(old);
      }
      const proof = o.proof(item);
      for (const s of extra.sources) {
        const row = el("p");
        row.append(link(s.title, s.url));
        proof.append(row);
      }
      const summary = el("div", "md-figures");
      const duration = extra.duration || "\u2014", fee = extra.fee || "\u2014";
      if (extra.durationRef) proof.append(el("p", "", "\u5B66\u5236\u636E\u6821\u65B9\u540C\u5E74\u540C\u540D\u9879\u76EE\u4EA4\u53C9\u53C2\u8003\uFF0C\u5E76\u975E\u672C\u7701\u8BA1\u5212\u539F\u8868\u6240\u5217\u3002"));
      if (extra.auxiliary) proof.append(el("p", "", "\u4E13\u4E1A\u4EE3\u53F7\u6765\u81EA\u6E56\u5357\u62DB\u751F\u8F85\u52A9\u8868\uFF0C\u6B63\u5F0F\u586B\u62A5\u4EE5\u7701\u8003\u8BD5\u9662\u5F53\u5E74\u8BA1\u5212\u4E3A\u51C6\u3002\u5B66\u8D39\u4E3A\u6BCF\u5B66\u5E74\u4EBA\u6C11\u5E01\u91D1\u989D\uFF0C\u5206\u6BB5\u6536\u8D39\u89C1\u4E13\u4E1A\u63D0\u793A\u3002"));
      const metrics = [
        [String(p.year).slice(-2) + "\u5E74\u62DB\u751F", p.planCount + "\u4EBA", ""],
        ["\u4E13\u4E1A\u4EE3\u7801", extra.code || "\u2014", extra.auxiliary ? "\u8F85\u52A9\u8868" : ""],
        ["\u5B66\u8D39/\u5B66\u5236", fee + " / " + duration, extra.durationRef ? "\u5B66\u5236\u53C2\u8003" : ""]
      ];
      for (const [label, value, origin] of metrics) {
        const metric = el("span", "", label + " ");
        metric.append(el("b", "", value));
        if (origin) metric.append(el("small", "", origin));
        summary.append(metric);
      }
      const lines = el("div", "md-years");
      const source = el("div", "md-proof");
      source.append(proof);
      const lead = el("div", "md-lead");
      lead.append(band, el("small", "", active.reference ? "\u5F85\u6838" : "\u7EC4\u7EBF"));
      if (item.referenceDelta !== null) lead.append(el("b", "", (item.referenceDelta > 0 ? "+" : "") + Number(item.referenceDelta.toFixed(1)) + "\u5206"));
      main.append(actions, summary, lines, source);
      card.append(lead, main);
      if (!readonly) {
        const isManual = stored.some((e) => !e.planId && duplicate([e], entry));
        const choose = button("md-add", isManual ? "\u5DF2\u624B\u586B" : "\u52A0\u5165\u5FD7\u613F\u8868", () => {
          slots = toggleSlot(slots, entry.planId, limit);
          error.textContent = "";
          update();
        });
        if (isManual) choose.disabled = true;
        else buttons.set(entry.planId, choose);
        card.append(choose);
      }
      rendered.set(item, card);
      return card;
    }
    function populate(resetPosition = false) {
      const y = body.scrollTop;
      const q = search.value.trim().toLowerCase();
      const data = active.items.filter((item) => item.plan.majorName.toLowerCase().includes(q)).map((item) => {
        const rows = years(item), facts = majorFacts(item.plan);
        const last = rows.find((r) => r.rank !== null)?.rank;
        const key = sort.value === "\u62DB\u751F\u4EBA\u6570" ? -item.plan.planCount : sort.value === "\u5B66\u8D39" ? /^\d+(\.\d+)?$/.test(facts.fee) ? Number(facts.fee) : Infinity : sort.value === "\u6700\u4F4E\u4F4D\u6B21" ? last ?? Infinity : last ? -last : Infinity;
        return { item, rows, key, code: facts.code || "~" };
      });
      data.sort((a, b) => a.key - b.key || a.code.localeCompare(b.code));
      const cards = data.map(({ item, rows }) => {
        const card = rendered.get(item) || makeCard(item);
        card.querySelector(".md-years").replaceChildren(...rows.map(yearLine));
        return card;
      });
      const focus = doc.activeElement;
      list.replaceChildren(...cards);
      if (!cards.length) list.append(el("p", "md-empty", "\u6682\u65E0\u6570\u636E"));
      if (focus instanceof HTMLElement && list.contains(focus)) focus.focus({ preventScroll: true });
      body.scrollTop = resetPosition ? 0 : y;
      update();
    }
    function loadYears() {
      const load = o.history;
      if (!load || plan().year <= 2024) return;
      const targets = [plan().year - 1, plan().year - 2].filter((year) => year >= 2024 && !history.has(year));
      const showStatus = () => {
        status.replaceChildren();
        if (failed.size) {
          status.append(el("span", "", [...failed].join("\u3001") + " \u5E74\u67E5\u8BE2\u5931\u8D25\u3002"), button("md-more", "\u91CD\u8BD5", loadYears));
        } else if (targets.some((y) => !history.has(y))) status.textContent = "\u67E5\u8BE2\u5386\u5E74\u4E13\u4E1A\u8BB0\u5F55\u4E2D\u2026";
        else status.textContent = "\u540C\u7701\u540C\u79D1\u7C7B\u540C\u540D\u4E13\u4E1A\u5386\u53F2\u53C2\u8003\uFF0C\u6279\u6B21\u3001\u9009\u79D1\u3001\u6821\u533A\u53EF\u80FD\u53D8\u5316\u3002\u7B49\u6548\u5206\u6309\u6700\u4F4E\u4F4D\u6B21\u6362\u7B97\uFF0C\u7F3A\u5931\u6216\u6709\u591A\u6761\u8BB0\u5F55\u663E\u793A \u2014\u3002";
      };
      failed.clear();
      showStatus();
      for (const year of targets) load(String(year)).then((packet) => {
        if (!box.open || signal.aborted) return;
        history.set(year, packet.records);
        populate();
        showStatus();
      }, () => {
        if (box.open && !signal.aborted) {
          failed.add(year);
          showStatus();
        }
      });
    }
    function activate(group, focus) {
      active = group;
      initialize();
      search.value = "";
      buttons.clear();
      rendered.clear();
      const item = first(), p = plan();
      const requirement = [...new Set(group.items.map((row) => shortSubject(row.plan)))];
      const total = group.items.reduce((n, i) => n + i.plan.planCount, 0);
      const summary = el("div", "md-meta");
      for (const text of ["\u9662\u6821\u4EE3\u7801 " + (item.line?.schoolCode || "\u2014"), "\u62DB\u751F\u4EBA\u6570 " + total, "\u9009\u79D1\u8981\u6C42 " + (requirement.length === 1 ? requirement[0] : "\u8BE6\u89C1\u4E13\u4E1A")])
        summary.append(el("span", "", text));
      schoolInfo.replaceChildren(el("h3", "", title(item)), summary);
      const hint = [];
      if (readonly) hint.push(readonly);
      else if (others) hint.push("\u672C\u7EC4\u53E6\u6709 " + others + " \u4E2A\u5DF2\u9009\u4E13\u4E1A\u672A\u5728\u672C\u5217\u8868\u663E\u793A\uFF0C\u4FDD\u5B58\u5C06\u4FDD\u7559\u8FD9\u4E9B\u4E13\u4E1A\u3002" + (hunanGroup(profile, p.groupCode || "") ? "\u4E13\u4E1A\u670D\u4ECE\u9002\u7528\u4E8E\u6574\u7EC4\u8BA1\u5212\u3002" : ""));
      if (!p.groupCode) hint.push("\u672A\u5217\u7EC4\u53F7\uFF0C\u4EE5\u4E0B\u5404\u4E13\u4E1A\u5355\u72EC\u6838\u5BF9\u62DB\u751F\u6761\u4EF6\u3002");
      if (sort.value === "\u5F55\u53D6\u6982\u7387" && !active.reference) hint.push("\u6682\u65E0\u4E13\u4E1A\u5F55\u53D6\u6982\u7387\uFF0C\u6309\u5F80\u5E74\u6700\u4F4E\u4F4D\u6B21\u53C2\u8003\u6392\u5E8F\u3002");
      notice.textContent = hint.join(" ");
      body.setAttribute("aria-label", (p.groupCode || "\u672A\u5217\u7EC4\u53F7") + " \u4E13\u4E1A");
      for (const [i, element] of [...tabs.children].entries()) {
        const tab = element;
        const selected = groups[i] === active;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected) {
          if (focus) tab.focus({ preventScroll: true });
          tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
        }
      }
      populate(true);
    }
    for (const [index, group] of groups.entries()) {
      const item = group.items[0], code = item.plan.groupCode || "\u672A\u5217";
      const tab = button("md-tab", "", () => {
        if (group !== active) activate(group, true);
      });
      tab.setAttribute("role", "tab");
      tab.dataset.group = code;
      const badge = el("span", "", group.reference ? "\u4E13\u9879" : item.band);
      badge.dataset.tier = group.reference ? "\u4E13\u9879" : item.band;
      tab.append(el("span", "", "[" + code + "]"), badge);
      tab.onkeydown = (e) => {
        const i = { ArrowRight: (index + 1) % groups.length, ArrowLeft: (index + groups.length - 1) % groups.length, Home: 0, End: groups.length - 1 }[e.key];
        if (i !== void 0) {
          e.preventDefault();
          if (i !== index) activate(groups[i], true);
        }
      };
      tabs.append(tab);
    }
    search.oninput = () => populate(true);
    sort.onchange = () => {
      const prob = "\u6682\u65E0\u4E13\u4E1A\u5F55\u53D6\u6982\u7387\uFF0C\u6309\u5F80\u5E74\u6700\u4F4E\u4F4D\u6B21\u53C2\u8003\u6392\u5E8F\u3002";
      notice.textContent = notice.textContent.replace(prob, "").trim();
      if (sort.value === "\u5F55\u53D6\u6982\u7387" && !active.reference) notice.textContent += prob;
      populate(true);
    };
    adjust.onchange = update;
    box.oncancel = (e) => {
      e.preventDefault();
      requestClose();
    };
    box.onclick = (e) => {
      if (e.target !== box) return;
      const r = box.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) requestClose();
    };
    box.addEventListener("gaojiu:selection-stale", () => {
      stale = true;
      const prompt = box.querySelector(".md-confirm[open]");
      if (prompt) prompt.close();
      for (const b of tabs.querySelectorAll("button")) b.disabled = true;
      update();
    });
    signal.addEventListener("abort", dispose, { once: true });
    box.showModal();
    activate(active, false);
    loadYears();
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
      const createOnSave = !!o.createOnSave && !reference;
      const cached = /* @__PURE__ */ new Map();
      function loadHistory(y) {
        const pending = cached.get(y);
        if (pending) return pending;
        const query = o.history(y).catch((error) => {
          cached.delete(y);
          throw error;
        });
        cached.set(y, query);
        return query;
      }
      const { items, category, range, score, conflict } = result;
      const schools = uniqueIndex(o.schools);
      const majors = uniqueIndex(o.majors.filter((m) => m.levelLabel === "\u666E\u901A\u672C\u79D1"));
      const sources2 = new Map(packet.sources.map((s) => [s.id, s]));
      function evidence(f) {
        const source = sources2.get(f.sourceId || "");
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
      function popup(title2) {
        const box = doc.createElement("dialog");
        box.className = "rec-popup";
        box.setAttribute("aria-label", title2);
        const close = button("\u5173\u95ED", () => box.close());
        const head = node("header");
        head.append(node("h3", title2), close);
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
      const details2 = node("details");
      details2.append(
        node("summary", comparable ? "\u5982\u4F55\u5206\u6863 \xB7 \u542B\u4E09\u5E74\u5BF9\u6BD4" : "\u5982\u4F55\u5206\u6863 \xB7 \u540C\u5E74\u4E13\u4E1A\u7EC4\u6295\u6863\u5206\u5DEE\u6F14\u7EC3"),
        node("p", "\u6309\u6A21\u62DF\u5206\u6570\u51CF\u6F14\u7EC3\u7EBF\u5206\u6863\u3002\u901A\u5E38\u4F7F\u7528\u540C\u5E74\u540C\u79D1\u7C7B\u672C\u79D1\u4E13\u4E1A\u7EC4\u6295\u6863\u7EBF\u3002\u4F4E\u4E8E \u221220 \u5206\u4E3A\u9AD8\u98CE\u9669\uFF0C\u221220 \u81F3\u4E0D\u8DB3 0 \u5206\u4E3A\u51B2\uFF0C0 \u81F3\u4E0D\u8DB3 10 \u5206\u4E3A\u7A33\uFF0C10 \u5206\u53CA\u4EE5\u4E0A\u4E3A\u4FDD\u3002\u4EC5\u4E3A\u7EC3\u4E60\u9608\u503C\uFF0C\u4E0D\u4EE3\u8868\u4E13\u4E1A\u5F55\u53D6\u7EBF\u3001\u8D44\u683C\u6216\u5F55\u53D6\u6982\u7387\u3002"),
        node("p", "\u4EC5\u5C55\u793A\u5DF2\u6536\u5F55\u4E14\u80FD\u6838\u5BF9\u9009\u79D1\u7684\u666E\u901A\u7C7B\u53CA\u4E2D\u5916\u5408\u4F5C\u672C\u79D1\u8BA1\u5212\u3002\u5408\u4F5C\u9879\u76EE\u987B\u6838\u5BF9\u8D39\u7528\u548C\u5916\u8BED\u8981\u6C42\uFF0C\u5B9A\u5236\u65B9\u6848\u4E0D\u81EA\u52A8\u7EB3\u5165\u3002\u7EC4\u7EBF\u540C\u5206\u672B\u4F4D\u53D6\u81EA\u540C\u5E74\u4E00\u5206\u4E00\u6BB5\u8868\u3002\u804C\u4E1A\u5173\u952E\u8BCD\u6309\u4E13\u4E1A\u76EE\u5F55\u6807\u7B7E\u7B5B\u9009\uFF0C\u4E0D\u4EE3\u8868\u5C31\u4E1A\u7387\u3002\u7F3A\u5C11\u552F\u4E00\u5BF9\u5E94\u7EC4\u7EBF\u6216\u53EF\u7528\u5206\u6570\u65F6\u6807\u4E3A\u5F85\u6838\u3002\u6570\u636E\u7248\u672C " + packet.version)
      );
      if (comparable) details2.append(node("p", "\u6709\u4E09\u5E74\u53EF\u6BD4\u8D44\u6599\u7684 " + comparable + " \u7EC4\u6309\u5F53\u5E74\u7EC4\u7EBF\u548C\u4E09\u5E74\u7B49\u6548\u5206\u4E2D\u4F4D\u6570\u4E2D\u8F83\u9AD8\u8005\u6F14\u7EC3\u3002\u8F83\u4E0A\u5E74\u7F29\u62DB\u65F6\u53D6\u4E09\u5E74\u6700\u9AD8\u503C\u3002\u5176\u4F59\u6309\u5F53\u5E74\u7EC4\u7EBF\u6F14\u7EC3\u3002\u8BED\u79CD\u3001\u4F53\u68C0\u7B49\u9650\u5236\u987B\u53E6\u67E5\u62DB\u751F\u7AE0\u7A0B\u3002"));
      if (result.row) details2.append(evidence(result.row));
      host.append(details2);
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
          ...plan.id && plan.majorName ? { planId: plan.id, planMajor: plan.majorName } : {},
          groupCode: plan.groupCode || "",
          note: [plan.year, plan.category, plan.batch, plan.admissionType, plan.subjectRequirements, plan.sourceLocator].join(" \xB7 ").slice(0, 600)
        };
      }
      if (canAdd) {
        let high = 0, unknown = 0;
        const checks = [];
        for (const entry of o.entries) {
          const found = items.filter((item) => duplicate([entry], asEntry(item)));
          const match = entry.schoolId && (entry.majorId || entry.planId) && found.length === 1 ? found[0] : void 0;
          const label = [directory.get(entry.schoolId)?.name || "\u9662\u6821\u5F85\u6838", entry.groupCode ? entry.groupCode + " \u7EC4" : "\u672A\u5217\u7EC4\u53F7", entry.planMajor || catalog.get(entry.majorId)?.name || "\u4E13\u4E1A\u5F85\u6838"].join(" \xB7 ");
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
      } else if (!reference) host.append(node("p", createOnSave ? "\u9009\u62E9\u53EF\u586B\u4E13\u4E1A\uFF0C\u9996\u6B21\u4FDD\u5B58\u5FD7\u613F\u65F6\u81EA\u52A8\u521B\u5EFA\u6A21\u62DF\u5FD7\u613F\u8868\u3002" : "\u5207\u6362\u5230\u540C\u7701\u540C\u5E74\u7684\u65B9\u6848\u540E\u518D\u52A0\u5165\u3002"));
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
        function choice(title2, values, current) {
          const field = doc.createElement("select");
          field.setAttribute("aria-label", title2);
          field.add(new Option(title2 + " \xB7 \u4E0D\u9650", ""));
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
        draw();
      }
      function subjectCount(rows) {
        return new Set(rows.map((i) => i.plan.majorName)).size;
      }
      function admissionWarning(plan) {
        const text = /外语(?:语种|成绩|单科)|语种|英语考生|色盲|色弱|体检|慎报|限招|不招|不予录取|不得报考|特殊要求|另有要求|较好的英语基础|不得转入|招考方向 试验班|谨慎报考|慎重报考|不允许转专业|学费为|办学地点/.test(plan.text || "") ? plan.text : void 0;
        return plan.notice || text;
      }
      function planProof(item) {
        const { plan, line } = item;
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
        return proof;
      }
      function historyButton({ plan }) {
        if (!o.history || plan.year <= 2024) return null;
        return button("\u5386\u5E74\u5F55\u53D6", () => {
          const box = popup("\u5386\u5E74\u5F55\u53D6");
          box.append(
            node("p", [plan.schoolName, plan.majorName, profile.province, category, plan.admissionType].join(" \xB7 ")),
            node("p", "\u540C\u540D\u4E13\u4E1A\u5F80\u5E74\u8BB0\u5F55\uFF0C\u6279\u6B21\u3001\u6821\u533A\u548C\u9009\u79D1\u53EF\u80FD\u4E0D\u540C\uFF0C\u4E0D\u4F5C\u4E3A\u5F53\u5E74\u7EC4\u7EBF\u3002")
          );
          for (let y = plan.year - 1; y >= Math.max(2024, plan.year - 2); y--) {
            const section = node("section", y + " \u5E74\u67E5\u8BE2\u4E2D\u2026");
            box.append(section);
            const target = y;
            loadHistory(String(target)).then((old) => {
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
        });
      }
      function detail(item) {
        const { plan, line } = item;
        const part = node("div", "", "rec-major");
        part.append(node("strong", plan.majorName), node("p", [plan.subjectRequirements, "\u8BA1\u5212 " + plan.planCount + " \u4EBA"].join(" \xB7 ")));
        const requirement = admissionWarning(plan);
        if (requirement) part.append(node("p", requirement, "rec-warning"));
        part.append(planProof(item));
        const old = historyButton(item);
        if (old) part.append(old);
        if (canAdd) {
          const entry = asEntry(item);
          const linked = entry.schoolId && entry.planId;
          const exists = linked && duplicate(o.entries, entry);
          const add = button(!linked ? "\u76EE\u5F55\u672A\u552F\u4E00\u5BF9\u5E94\uFF0C\u8BF7\u624B\u52A8\u6838\u5BF9" : exists ? "\u5DF2\u52A0\u5165" : "\u52A0\u5165\u5FD7\u613F\u8868", () => {
            if (!signal.aborted) o.add(entry);
          });
          const reason = linked && !exists ? planLimit(profile, [...o.entries, entry], entry) : "";
          add.disabled = !linked || !!exists || !!reason;
          if (reason) part.append(node("p", reason, "rec-warning"));
          part.append(add);
        }
        if (createOnSave) {
          const pick = button("\u52A0\u5165\u5FD7\u613F\u8868", () => launch([item], [item], pick));
          pick.disabled = !asEntry(item).schoolId || !item.plan.id;
          part.append(pick);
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
      function launch(rows, pool, trigger, fromList = false) {
        const target = rows[0], p = target.plan;
        const selected = { items: rows };
        const groups = [selected];
        const own = pool.filter((i) => i.plan.schoolName === p.schoolName);
        for (const items2 of schoolCards(own)) {
          if (!items2.includes(target)) groups.push({ items: items2 });
        }
        if (mode === "\u9662\u6821" && !filters.major && !filters.kind && !filters.discipline && !filters.job && !filters.compare) {
          for (const line of references.filter((r) => r.schoolName === p.schoolName)) {
            const special = specialPlans(packet.records, line);
            if (!special.length) continue;
            groups.push({
              reference: "\u987B\u53E6\u6838\u4E13\u9879\u8D44\u683C\u548C\u9009\u79D1\uFF0C\u4EC5\u4F9B\u67E5\u8BE2\uFF0C\u4E0D\u80FD\u52A0\u5165\u666E\u901A\u5FD7\u613F\u3002",
              items: special.map((plan) => ({
                plan,
                line,
                delta: null,
                band: "\u5F85\u6838",
                kind: plan.admissionType,
                referenceDelta: null,
                trend: null,
                rankDelta: null,
                lineRank: null
              }))
            });
          }
        }
        groups.sort((a, b) => (a.items[0].plan.groupCode || "").localeCompare(b.items[0].plan.groupCode || "", "zh-CN", { numeric: true }));
        const entry = asEntry(target);
        openMajorDialog({
          host,
          trigger,
          groups,
          selected,
          profile,
          stored: o.entries,
          asEntry,
          score,
          rank: conflict ? null : profile.rank ? Number(profile.rank) : range?.[1] ?? null,
          points: packet.records.filter((r) => r.type === "rank"),
          readonly: reference ? "\u5386\u53F2\u6F14\u7EC3\u4EC5\u4F9B\u6D4F\u89C8\uFF0C\u4E0D\u4F1A\u5199\u5165\u5F53\u5E74\u5FD7\u613F\u8868\u3002" : !o.commit || !canAdd && !createOnSave ? "\u5207\u6362\u5230\u540C\u7701\u540C\u5E74\u7684\u5FD7\u613F\u8868\u540E\u53EF\u52A0\u5165\u3002" : "",
          newPlan: createOnSave,
          commit: (next, selected2) => {
            const active = asEntry(selected2);
            const count2 = next.filter((x) => x.schoolId === active.schoolId && x.groupCode === active.groupCode && x.planId).length;
            if (!fromList) {
              filters.returnTo = entry.planId || "";
              filters.feedback = "\u5DF2\u4FDD\u5B58 \xB7 " + selected2.plan.schoolName + (active.groupCode ? " " + active.groupCode + " \u7EC4" : "") + " \xB7 " + count2 + " \u4E2A\u4E13\u4E1A";
            }
            const error = o.commit(next);
            if (error) {
              delete filters.returnTo;
              delete filters.feedback;
            } else if (fromList) o.review?.();
            return error;
          },
          school,
          major,
          warning: admissionWarning,
          proof: planProof,
          historyButton,
          history: o.history ? loadHistory : void 0,
          popup,
          compare: (item) => item.trend ? compareYears(item.trend) : null,
          signal
        });
      }
      function card(rows, pool) {
        const first = rows[0];
        const { plan, line, delta, lineRank } = first;
        const info2 = school(first);
        const el = node("article", "", "rec-card");
        const badge = node("b", first.band);
        badge.dataset.tier = first.band;
        const title2 = node("h3", plan.schoolName + (plan.groupCode ? " \u3014" + plan.groupCode + " \u7EC4\u3015" : " \xB7 \u672A\u5217\u7EC4\u53F7\uFF0C\u9010\u9879\u6838\u9A8C"));
        title2.prepend(badge);
        const meta = [info2?.province, info2?.city, info2?.ownership === "\u672A\u6807\u6CE8" ? "" : info2?.ownership, info2?.supervisor, plan.batch, first.kind].filter(Boolean);
        el.append(title2, node("p", meta.join(" / "), "rec-meta"));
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
          const available = !!asEntry(first).schoolId && rows.every((i) => !!i.plan.id) && new Set(rows.map((i) => i.plan.id)).size === rows.length;
          const label = available ? "\u53EF\u586B\u4E13\u4E1A" : "\u67E5\u770B\u4E13\u4E1A";
          const toggle = button(label + "\uFF08" + rows.length + "\uFF09", () => launch(rows, pool, toggle));
          toggle.className = "rec-expand";
          toggle.setAttribute("aria-haspopup", "dialog");
          toggle.setAttribute("aria-expanded", "false");
          toggle.dataset.group = plan.groupCode || "";
          if (rows.some((i) => duplicate(o.entries, asEntry(i)))) el.append(node("span", "\u5DF2\u52A0\u5165", "rec-picked"));
          el.append(toggle);
        }
        if (plan.id) el.dataset.plan = plan.id;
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
        list.replaceChildren(...cards.slice(0, limit).map((rows) => card(rows, pool)));
        if (filters.returnTo) {
          const row = [...list.children].find((c) => c.dataset.plan === filters.returnTo);
          delete filters.returnTo;
          const trigger = row?.querySelector(".rec-expand");
          const saved = node("div", filters.feedback || "\u5DF2\u4FDD\u5B58", "rec-saved");
          saved.setAttribute("role", "status");
          delete filters.feedback;
          if (o.review) saved.append(button("\u67E5\u770B\u5FD7\u613F\u8868", o.review));
          (row || list).append(saved);
          trigger?.focus({ preventScroll: true });
          saved.scrollIntoView({ block: "nearest" });
        }
        if (cards.length > limit) list.append(button("\u663E\u793A\u66F4\u591A", () => {
          limit += 12;
          draw();
        }));
      }
      if (canAdd) o.bindEditor?.((entry, trigger) => {
        if (signal.aborted || !entry.planId) return false;
        const group = schoolCards(items).find((rows) => rows.some((i) => duplicate([entry], asEntry(i))));
        if (!group) return false;
        launch(group, items, trigger, true);
        return true;
      });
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

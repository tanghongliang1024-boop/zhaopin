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

  // src/modules/admissions/domain/simulation.ts
  var simulation_exports = {};
  __export(simulation_exports, {
    audit: () => audit,
    duplicate: () => duplicate,
    grouped: () => grouped,
    subjectError: () => subjectError
  });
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
  return __toCommonJS(simulation_exports);
})();

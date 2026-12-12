# 2026 目录验收依据

2026-12-12 直接读取公开原件。将原表的代码和名称保留为字符串，按层次分组。每行取 [代码, 名称]，用 JavaScript 数组默认 sort 排序，JSON.stringify 无缩进序列化后取 UTF-8 SHA-256。结果见 tests/data/education-catalogues.test.ts。目录更新时须先复核原件和差异，再由另一人核对摘要。禁止从站内数据倒推期望值。

- [教育部全国普通高校名单](https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/A03/202606/t20260618_1441074.html) 普通高校工作表的 A 列为数字序号，C 列十位代码与 B 列名称配对。排除成人高校和省份小计。XLS 文件 SHA-256 为 29c40f083b639888e429cf40b68f9a75782d1ce81131c99aabca65b65b36eaea。
- [本科目录原件](https://www.moe.gov.cn/srcsite/A08/moe_1034/s3882/202604/W020260427440749576927.pdf) 按页按行读取版式文本，识别序号后的 6 或 7 位数字和 T、K、TK 后缀，去掉名称后“（注”起的说明，核对分栏、跨页和重复。第 10 页外国语言文学类有 8 个七位数字代码。修复前的志愿提取程序只接受六位数字，还把 875 写进断言。库内 scripts/data/sync-admissions-majors.mjs 复用已按原件验收的本科表，仅增补缺失行。执行后同步根目录镜像并刷新页面资源版本。
- [职业教育目录原件](https://t2.chei.com.cn/news/getfile/2293872807-2293872806-8d42e48185e6efc8c580dff9e81c36d6.docx) 取 OOXML 第二、第三张表中的专业序号行，逐行核对专业代码与名称。保留前导零与 K，专科、职业本科分别计算。PDF 和 DOCX 原件摘要见 src/modules/career-atlas-v4/data/education-sources.json。
- [广东省教育厅附件](https://edu.gd.gov.cn/attachment/0/441/441034/3491666.doc) 第 1–13 项、河北省发展改革委冀发改高技〔2026〕254号附件第 11 页起的 13 校、浙江浙政办发〔2015〕34号及另两批 7+3 校，分别核对 tests/data/provincial-school-profiles.test.ts 中的校名组。原文逐项链接见 docs/data/省级重点及整校建设院校核查.md。其余省级来源按已有台账检查展示一致性，未把台账当作全国独立完整名单。

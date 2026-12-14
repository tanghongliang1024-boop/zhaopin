import type {Reference} from './admissions-screening';

// Independently read from the universities on 2026-12-14. Preserve the printed labels.
// Neither the reviewed records nor the audit queue are input to the published database.
const px={code:'4136010895',year:2026,majorName:'智能科学与技术',category:'物理组',
  subjectRequirements:'物理+化学',url:'https://zsw.pxc.jx.cn/'};
const law={code:'4136010417',year:2025,province:'江西',majorName:'法学',batch:'本科',schoolCode:'8213',
  url:'https://zsw.jxycu.edu.cn/zsw/2025/0610/c2076a139552/page.htm'};
export const officialChecks:Reference[]=[
  {...px,province:'江西',batch:'普通类本科批',planCount:92,locator:'历年分数/计划 → 招生计划 → 江西省 2026 第37行'},
  {...px,province:'湖南',batch:'本科批（普通类）',planCount:1,locator:'历年分数/计划 → 招生计划 → 湖南省 2026 第13行'},
  {...law,category:'历史类',groupCode:'101',majorCode:'04',planCount:85,locator:'历史类非定向第101组，专业04'},
  {...law,category:'物理类',groupCode:'501',majorCode:'A2',planCount:33,locator:'物理类非定向第501组，专业A2'},
  {code:'4136010417',year:2026,province:'湖南',category:'物理类',majorName:'数字经济',universityMajorCode:'C1',
    batch:'本科批（普通）',planCount:2,url:'https://zsw.jxycu.edu.cn/zsw/2024/0710/c2040a129746/page.htm',
    locator:'校方计划平台 → 2026 湖南 本科 物理类 本科批（普通） 普通类 非定向 普通类 第1行'}
];

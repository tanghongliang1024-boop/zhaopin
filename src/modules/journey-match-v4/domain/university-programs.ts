export interface UniversityProgram {
  school:string;
  year:number;
  level:'bachelor'|'vocational-bachelor'|'college';
  names:readonly string[];
  code:string;
  schoolUrl:string;
  nationalUrl:string;
  trackNote?:{name:string;pattern:RegExp};
}

// The university's 2026 training plan identifies the teacher track and bachelor level.
// The 2026 Ministry of Education catalog (PDF page 7) identifies its national code.
export const verifiedPrograms:readonly UniversityProgram[]=[{
  school:'湖南师范大学',year:2026,level:'bachelor',code:'050101',
  names:['汉语言文学','汉语言文学(师范类)','汉语言文学（师范类）'],
  trackNote:{name:'汉语言文学',pattern:/(?:^|[。；;，,\s])师范类(?:[。；;，,\s]|$)/},
  schoolUrl:'https://sdwxy.hunnu.edu.cn/info/1058/6823.htm',
  nationalUrl:'https://www.moe.gov.cn/srcsite/A08/moe_1034/s3882/202604/W020260427440749576927.pdf#page=7'
}];

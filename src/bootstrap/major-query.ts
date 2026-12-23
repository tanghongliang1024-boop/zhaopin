import {printedPlans} from '../modules/admissions/domain/printed-plans';
import {schoolNameFilter} from '../modules/admissions/domain/school-query';
import {hasFilingTable,publishedQuota,directMajorName,validSummaries,memberPlanLookup,majorCodeLookup} from '../modules/admissions/domain/major-query';
const queries={printedPlans,directMajorName,validSummaries,memberPlanLookup,schoolNameFilter,majorCodeLookup,hasFilingTable,publishedQuota};
(window as unknown as {GaojiuMajorQuery:typeof queries}).GaojiuMajorQuery=queries;

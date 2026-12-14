import {printedPlans} from '../modules/admissions/domain/printed-plans';
import {schoolNameFilter} from '../modules/admissions/domain/school-query';
import {hasFilingTable,publishedQuota,directMajorName,validSummaries,majorCodeLookup} from '../modules/admissions/domain/major-query';
const queries={printedPlans,directMajorName,validSummaries,schoolNameFilter,majorCodeLookup,hasFilingTable,publishedQuota};
(window as unknown as {GaojiuMajorQuery:typeof queries}).GaojiuMajorQuery=queries;

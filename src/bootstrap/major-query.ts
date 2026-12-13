import {printedPlans} from '../modules/admissions/domain/printed-plans';
import {schoolNameFilter} from '../modules/admissions/domain/school-query';
import {directMajorName,validSummaries,majorCodeLookup} from '../modules/admissions/domain/major-query';
(window as unknown as {GaojiuMajorQuery:{printedPlans:typeof printedPlans;majorCodeLookup:typeof majorCodeLookup;directMajorName:typeof directMajorName;validSummaries:typeof validSummaries;schoolNameFilter:typeof schoolNameFilter}}).GaojiuMajorQuery={printedPlans,directMajorName,validSummaries,schoolNameFilter,majorCodeLookup};

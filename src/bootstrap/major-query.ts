import {schoolNameFilter} from '../modules/admissions/domain/school-query';
import {directMajorName,validSummaries,majorCodeLookup} from '../modules/admissions/domain/major-query';
(window as unknown as {GaojiuMajorQuery:{majorCodeLookup:typeof majorCodeLookup;directMajorName:typeof directMajorName;validSummaries:typeof validSummaries;schoolNameFilter:typeof schoolNameFilter}}).GaojiuMajorQuery={directMajorName,validSummaries,schoolNameFilter,majorCodeLookup};

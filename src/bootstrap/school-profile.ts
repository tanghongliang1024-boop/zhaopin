import { renderSchoolProfile } from '../modules/admissions/index';
import registry from '../modules/admissions/adapters/school-designations.json';
import introductions from '../modules/admissions/adapters/school-introductions.json';

// Explicit legacy bootstrap only; the domain and renderer have no global effects.
const api = {
  render(school: Parameters<typeof renderSchoolProfile>[0]): string {
    return renderSchoolProfile(school, {...registry,introductions});
  }
};
(window as unknown as { GaojiuSchoolProfile: typeof api }).GaojiuSchoolProfile = api;

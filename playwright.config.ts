import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e', timeout:30000,
  fullyParallel:false, workers:1, reporter:'list',
  use:{channel:'chrome',headless:true,viewport:{width:1280,height:900},trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'node scripts/test/system-server.mjs',url:'http://127.0.0.1:8877',reuseExistingServer:!process.env.CI,timeout:60000},
  projects:[
    {name:'ui',testMatch:'growth-ui.spec.ts'},
    {name:'system',testMatch:['v2-system.spec.ts','legacy-system.spec.ts','legacy-resume-system.spec.ts'],use:{baseURL:'http://127.0.0.1:8877'}},
  ],
});

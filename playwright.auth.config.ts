import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',testMatch:'auth-real*.spec.ts',timeout:45000,fullyParallel:false,workers:1,reporter:'list',
  use:{channel:'chrome',headless:true,baseURL:'http://127.0.0.1:8882',viewport:{width:390,height:844},trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'node scripts/test/auth-server.mjs',url:'http://127.0.0.1:8882',reuseExistingServer:process.env.AUTH_REUSE_SERVER==='1'&&!process.env.CI,timeout:90000},
});

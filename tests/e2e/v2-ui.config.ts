import {defineConfig} from '@playwright/test';

// Isolated UI-fixture project; never starts the V1 database server on 8877.
export default defineConfig({
  testDir:'.',testMatch:'v2-ui*.spec.ts',timeout:30000,
  fullyParallel:false,workers:1,reporter:'list',
  outputDir:'../../test-results/v2-ui',
  use:{channel:'chrome',headless:true,baseURL:'http://127.0.0.1:8880',viewport:{width:1280,height:900},trace:'retain-on-failure',screenshot:'only-on-failure'},
});

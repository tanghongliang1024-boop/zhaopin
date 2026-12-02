import {main} from '../src/bootstrap/job-refresh.ts';

void main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
// A screenshot may fail for the same reason as navigation. Keep both diagnostics.
module.exports=async function reportFailure(key,error,details,capture){
 process.exitCode=1;
 console.error('FAIL',key,error?.message??String(error),details);
 try{await capture()}
 catch(secondary){console.error('SCREENSHOT',key,secondary?.message??String(secondary))}
};

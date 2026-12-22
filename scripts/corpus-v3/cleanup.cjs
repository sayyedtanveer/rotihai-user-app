
'use strict';
const fs=require('node:fs'),path=require('node:path');
const scratch=path.resolve(__dirname,'../../review/craving-v3/scratch'),target=path.resolve(process.argv[2]||scratch);
// Verify final absolute target before recursive deletion; frozen fixtures and
// application/database directories can never be cleanup targets.
if(target!==scratch&&!target.startsWith(scratch+path.sep))throw Error('Cleanup only permits the dedicated review/craving-v3/scratch tree');
if(fs.existsSync(target)){fs.rmSync(target,{recursive:true,force:true});console.log(JSON.stringify({removed:target,databaseTouched:false,frozenDataTouched:false}));}else console.log(JSON.stringify({alreadyClean:target,databaseTouched:false,frozenDataTouched:false}));


'use strict';
const fs=require('node:fs'),path=require('node:path'),{validate}=require('./validate.cjs'),{write}=require('./generate.cjs');
const fixture=path.resolve(__dirname,'../../tests/fixtures/craving-v3');
if(fs.existsSync(path.join(fixture,'FROZEN.json'))){console.log(JSON.stringify({action:'validated-existing-frozen-fixtures',...validate(fixture)},null,2));}
else{console.log(JSON.stringify({action:'generated-new-fixtures',manifest:write(fixture),validation:validate(fixture)},null,2));}

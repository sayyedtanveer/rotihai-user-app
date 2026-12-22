const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync('src/application/user/auth/entryKeyboard.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(require,m,m.exports);const {entryKeyboardScroll:scroll}=m.exports;
test('covered mobile field scrolls above the actual keyboard with breathing room',()=>assert.equal(scroll({y:500,height:50},{y:24,height:700},430,0),138));
test('resized viewport is respected even if keyboard event coordinates are stale',()=>assert.equal(scroll({y:400,height:50},{y:24,height:350},500,20),114));
test('visible field does not jump when typing or keyboard height is unchanged',()=>assert.equal(scroll({y:200,height:50},{y:24,height:350},400,40),40));
test('switching from mobile to a name field above the scroll viewport reveals it',()=>assert.equal(scroll({y:10,height:50},{y:24,height:350},400,100),68));
test('safe areas and current scroll offset participate in reveal calculation',()=>assert.equal(scroll({y:340,height:54},{y:60,height:340},380,80),112));
test('large text field and short viewport produce a valid nonnegative target',()=>{const target=scroll({y:200,height:80},{y:24,height:240},260,10);assert.equal(target,48);assert.equal(scroll({y:-10,height:40},{y:24,height:350},400,0),0);});
test('missing layout during mount does not generate a spurious scroll',()=>assert.equal(scroll({y:500,height:50},{y:0,height:0},430,12),12));

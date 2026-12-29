'use strict';
const fs = require('fs');
let t = fs.readFileSync('valore/src/routes.js', 'utf8');
const re = /save\(db\);\n(\s*)(logAction\(.*\);)/g;
let count = 0;
t = t.replace(re, (m, indent, logline) => logline + '\n' + indent + 'save(db);');
fs.writeFileSync('valore/src/routes.js', t);
console.log('swapped, remaining:', (t.match(/save\(db\);\n\s*logAction/g) || []).length);

import {run,GROWTH,defaults} from '../site/model.js';import fs from 'fs';
const cs=JSON.parse(fs.readFileSync(process.argv[2]));
console.log(JSON.stringify(cs.map(([q,g,o])=>run({...defaults(),...q},{...GROWTH[g],...o}).years)));

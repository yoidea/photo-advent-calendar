import assert from 'node:assert/strict';
import { calendarPlacement, parseDisplay, ROKUYO } from '../lib/calendar-layout.ts';

const days = Array.from({length:24}, (_,i)=>i+1);
const layout = (year,scheme) => calendarPlacement(year,{view:'calendar',scheme},days);
for (const year of [2026,2027,2028,2033]) {
  for (const scheme of ['sunday','monday','rokuyo']) {
    const result=layout(year,scheme);
    assert.deepEqual(result.cells.filter(d=>d!==null),days);
    assert.equal(result.cells.length%result.columns,0);
    assert.equal(result.headings.length,result.columns);
    if(scheme!=='rokuyo') for(const day of days) {
      const weekday=new Date(Date.UTC(year,11,day)).getUTCDay();
      assert.equal(result.cells.indexOf(day)%7,(weekday+(scheme==='monday'?6:0))%7);
    }
  }
}
assert.equal(layout(2026,'sunday').cells.indexOf(1),2);
assert.equal(layout(2026,'monday').cells.indexOf(1),1);
const six=layout(2026,'rokuyo');
assert.deepEqual(six.headings,ROKUYO);
assert.equal(six.cells.indexOf(1)%6,1); // 旧暦10月23日・友引
assert.equal(six.cells.indexOf(8)%6,2); // 旧暦10月30日・先負
assert.equal(six.cells.indexOf(9)%6,4); // 旧暦11月1日・大安、月替わりで周期が変わる
assert.equal(six.cells[six.cells.indexOf(9)-1],null);
assert.deepEqual(calendarPlacement(2026,{view:'adaptive',scheme:'rokuyo'},days),{columns:0,headings:[],cells:days});
for(const value of [null,undefined,'broken',{}, {view:'other',scheme:'other'}]) assert.deepEqual(parseDisplay(value),{view:'calendar',scheme:'sunday'});
assert.deepEqual(parseDisplay({view:'adaptive',scheme:'monday'}),{view:'adaptive',scheme:'monday'});
assert.deepEqual(parseDisplay({view:'adaptive-small',scheme:'rokuyo'}),{view:'adaptive-small',scheme:'rokuyo'});
assert.deepEqual(calendarPlacement(2026,{view:'adaptive-small',scheme:'sunday'},days),{columns:0,headings:[],cells:days});
console.log('PASS: weekday alignment, six-column lunar-month transition, chronological 24 photos, adaptive layout, and preference validation');

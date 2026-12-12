import assert from 'node:assert/strict';
import { releaseAt, isReleased, canReadEntry, normalizeEmail, newToken, tokenHash } from '../lib/advent.ts';
import { normalizeTimeZone, startOfDay, localYear, localInputToEpoch, epochToLocalInput } from '../lib/time-zone.ts';
let checks=0;
const eq=(actual,expected)=>{assert.equal(actual,expected);checks++;};
const zones=[
 ['UTC','2026-12-01T00:00:00Z'],
 ['Asia/Tokyo','2026-11-30T15:00:00Z'],
 ['America/New_York','2026-12-01T05:00:00Z'],
 ['America/Los_Angeles','2026-12-01T08:00:00Z'],
 ['Australia/Sydney','2026-11-30T13:00:00Z'],
 ['Pacific/Kiritimati','2026-11-30T10:00:00Z'],
 ['Pacific/Honolulu','2026-12-01T10:00:00Z'],
 ['Asia/Kathmandu','2026-11-30T18:15:00Z'],
];
for(const [zone,iso] of zones){
 const instant=Date.parse(iso);
 eq(releaseAt(2026,1,zone),instant);
 eq(isReleased(2026,1,instant-1,zone),false);
 eq(isReleased(2026,1,instant,zone),true);
}
eq(releaseAt(2026,24,'Asia/Tokyo'),Date.parse('2026-12-23T15:00:00Z'));
eq(releaseAt(2026,1),Date.parse('2026-12-01T00:00:00Z'));
const sameInstant=Date.parse('2026-11-30T15:00:00Z');
eq(isReleased(2026,1,sameInstant,'Asia/Tokyo'),true);
eq(isReleased(2026,1,sameInstant,'Pacific/Honolulu'),false);
eq(canReadEntry(false,false),false);
eq(canReadEntry(true,false),true);
eq(canReadEntry(false,true),true); // Opening stays valid when travelling to an earlier local date.
eq(canReadEntry(true,true),true);
eq(localYear(Date.parse('2026-12-31T15:30:00Z'),'Asia/Tokyo'),2027);
eq(localYear(Date.parse('2026-12-31T15:30:00Z'),'UTC'),2026);
eq(localYear(Date.parse('2027-01-01T03:00:00Z'),'Pacific/Honolulu'),2026);
eq(localYear(Date.parse('2026-12-31T10:30:00Z'),'Pacific/Kiritimati'),2027);
// Midnight skipped by DST: use the actual first instant of that local date.
eq(startOfDay(2018,11,4,'America/Sao_Paulo'),Date.parse('2018-11-04T03:00:00Z'));
// A full skipped date is resolved to the next existing local date.
eq(startOfDay(2011,12,30,'Pacific/Apia'),Date.parse('2011-12-30T10:00:00Z'));
eq(localInputToEpoch('2026-03-08T02:30','America/New_York'),Date.parse('2026-03-08T07:30:00Z'));
eq(epochToLocalInput(Date.parse('2026-03-08T07:30:00Z'),'America/New_York'),'2026-03-08T03:30');
eq(localInputToEpoch('2026-11-01T01:30','America/New_York'),Date.parse('2026-11-01T05:30:00Z'));
eq(epochToLocalInput(sameInstant,'Asia/Tokyo'),'2026-12-01T00:00');
eq(epochToLocalInput(sameInstant,'Pacific/Honolulu'),'2026-11-30T05:00');
for(const invalid of [undefined,null,0,'','Invalid/Zone','+09:00','-03:00','GMT+9','x'.repeat(101)])eq(normalizeTimeZone(invalid),null);
eq(normalizeTimeZone('Asia/Tokyo'),'Asia/Tokyo');eq(normalizeTimeZone('UTC'),'UTC');
eq(normalizeTimeZone('US/Eastern'),'US/Eastern');
eq(releaseAt(2026,1,'US/Eastern'),Date.parse('2026-12-01T05:00:00Z'));
eq(normalizeTimeZone('Asia/Calcutta'),'Asia/Calcutta');
eq(normalizeEmail(' Person@Example.COM '),'person@example.com');
const token=newToken();eq(token.length,64);eq((await tokenHash(token)).length,64);eq(await tokenHash(token),await tokenHash(token));assert.notEqual(newToken(),token);checks++;
console.log(`PASS: ${checks} local-midnight, date-line, DST, year, sticky-opening, identity, and invitation-token checks`);

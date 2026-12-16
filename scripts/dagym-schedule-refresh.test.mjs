import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function run({ done = false, failMonth = '', explicitDate = '', monthlyOnly = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dagym-rollover-'));
  try {
    for (const dir of ['scripts', 'bin', 'work/dagym-sync']) fs.mkdirSync(path.join(root, dir), { recursive:true });
    fs.copyFileSync(new URL('./dagym-monthly-pt-sync.sh', import.meta.url), path.join(root,'scripts/run.sh'));
    const write = (name, text) => fs.writeFileSync(path.join(root,'bin',name), '#!/bin/bash\n'+text, {mode:0o700});
    write('date', 'case "$*" in *+%H%M*) echo 1205;; *+%Y-%m*) echo 2026-12;; *) echo 2026-11-30;; esac\n');
    write('curl', 'exit 0\n');
    write('ps', `echo '--remote-debugging-port=9235 --user-data-dir=${root}/collector-browser-profile'\n`);
    write('node', `echo "$(basename "$1") $DAGYM_MONTH" >> '${root}/trace'
case "$1" in
 *dagym-upload-pending.mjs) exit 0;;
 *dagym-monthly-pt-sync.mjs) [ "$DAGYM_MONTH" != '${failMonth}' ];;
 *) exit 0;;
esac
`);
    const marker = path.join(root,'work/dagym-sync/last-successful-target-date');
    fs.writeFileSync(marker, done ? '2026-11-30\n' : '2026-11-29\n');
    fs.writeFileSync(path.join(root,'work/dagym-sync/dagym-collector-browser.pid'),'12345');
    const env = {...process.env, PATH:`${root}/bin:${process.env.PATH}`, NODE_BIN:`${root}/bin/node`, DAGYM_DATE:explicitDate, DAGYM_MONTH:'', DAGYM_SYNC_FORCE:'0', DAGYM_SYNC_DRY_RUN:'0', DAGYM_SYNC_DAILY_ONLY:'0', DAGYM_SYNC_MONTHLY_ONLY:monthlyOnly?'1':'0', DAGYM_BROWSER_SYNC_SECRET:'fixture', DAGYM_SYNC_ACCESS_TOKEN:'fixture'};
    let status=0;
    try { execFileSync('/bin/bash',[path.join(root,'scripts/run.sh')],{env,stdio:'pipe'}); } catch (error) { status=error.status; }
    return {status,trace:fs.readFileSync(path.join(root,'trace'),'utf8'),marker:fs.readFileSync(marker,'utf8').trim()};
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
}
test('month rollover collects closing month and current month without repeating saved daily capture', () => {
  const result=run(); assert.equal(result.status,0);
  assert.match(result.trace,/dagym-monthly-pt-sync.mjs 2026-11/);
  assert.match(result.trace,/dagym-monthly-pt-sync.mjs 2026-12/);
  assert.doesNotMatch(result.trace,/dagym-daily-sync.mjs/);
  assert.equal(result.marker,'2026-11-30');
});
test('completed daily marker does not block current-month refresh', () => {
  const result=run({done:true}); assert.equal(result.status,0);
  assert.match(result.trace,/dagym-monthly-pt-sync.mjs 2026-12/);
  assert.doesNotMatch(result.trace,/dagym-monthly-pt-sync.mjs 2026-11/);
});
test('new-month failure cannot advance completion marker', () => {
  const result=run({failMonth:'2026-12'}); assert.equal(result.status,1); assert.equal(result.marker,'2026-11-29');
});
test('explicit historical date stays within requested month', () => {
  const result=run({explicitDate:'2026-10-31'}); assert.equal(result.status,0);
  assert.match(result.trace,/dagym-monthly-pt-sync.mjs 2026-10/); assert.doesNotMatch(result.trace,/2026-12/);
});
test('monthly-only refresh skips daily uploader and completion marker', () => {
  const result=run({monthlyOnly:true}); assert.equal(result.status,0);
  assert.match(result.trace,/dagym-monthly-pt-sync.mjs 2026-12/);
  assert.doesNotMatch(result.trace,/dagym-upload-pending|dagym-daily-sync|dagym-sync-health/);
  assert.equal(result.marker,'2026-11-29');
});

test('health cannot report success without the requested current-month receipt', async () => {
  const { atomicJson, verifySync } = await import('./dagym-sync-health.mjs');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dagym-health-rollover-'));
  try {
    const stamp='2026-12-01T01:00:00Z', dateKey='2026-11-30';
    const domains=Object.fromEntries([['attendance','/dashboard/attendance','daily'],['sales','/sales/list','month-to-date'],['members','/member/list','point-in-time']].map(([key,source,period])=>[key,{ok:true,authenticated:true,rangeVerified:true,source,period,capturedAt:stamp}]));
    atomicJson(path.join(root,`work/dagym-daily-sync/${dateKey}.json`),{dateKey,metrics:{visits:0,sales:0},domains,uploaded:{ok:true,dateKey,syncedAt:stamp}});
    const month=m=>({monthKey:m,complete:true,eventCount:0,uploaded:{ok:true,monthKey:m,complete:true,saved:0,syncedAt:stamp}});
    atomicJson(path.join(root,'work/dagym-monthly-schedule/2026-11.json'),month('2026-11'));
    assert.throws(()=>verifySync(dateKey,root,'2026-12'));
    atomicJson(path.join(root,'work/dagym-monthly-schedule/2026-12.json'),month('2026-12'));
    assert.equal(verifySync(dateKey,root,'2026-12').scheduleSaved,true);
    atomicJson(path.join(root,'work/dagym-monthly-schedule/2026-12.json'),{...month('2026-12'),uploaded:{...month('2026-12').uploaded,saved:1}});
    assert.throws(()=>verifySync(dateKey,root,'2026-12'));
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

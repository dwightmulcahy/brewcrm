import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {ROOT} from './pbfake.mjs';

test('service worker caches only the generic offline fallback and never API responses',async()=>{
  const listeners={},calls=[],deleted=[];
  let fail=false;
  const cache={addAll:async paths=>paths.forEach(p=>calls.push(['cache',p])),match:async p=>({fallback:p})};
  const caches={open:async n=>{assert.equal(n,'brewcrm-offline-v2');return cache;},keys:async()=>['brewcrm-offline-v2','brewcrm-offline-v0','other-app'],delete:async k=>deleted.push(k)};
  const self={location:{origin:'https://crm.example'},addEventListener:(kind,fn)=>listeners[kind]=fn,skipWaiting:async()=>calls.push('skip'),clients:{claim:async()=>calls.push('claim')}};
  const context=vm.createContext({self,caches,URL,fetch:async req=>{if(fail)throw Error('offline');return {online:req.url};}});
  const file=path.join(ROOT,'pb_public/sw.js');
  vm.compileFunction(readFileSync(file,'utf8'),[],{filename:file,parsingContext:context})();
  let promise;
  listeners.install({waitUntil:p=>promise=p});await promise;
  assert.deepEqual(calls,[['cache','/offline.html'],['cache','/cold.js'],'skip']);
  listeners.activate({waitUntil:p=>promise=p});await promise;
  assert.deepEqual(deleted,['brewcrm-offline-v0']);assert.equal(calls.at(-1),'claim');
  const request=(url,method='GET',mode='navigate')=>{promise=undefined;listeners.fetch({request:{url,method,mode},respondWith:p=>promise=p});return promise;};
  for(const [url,method,mode] of [['https://crm.example/api/crm/status'],['https://crm.example/_/'],['https://other.example/'],['https://crm.example/','POST'],['https://crm.example/','GET','cors']]) assert.equal(request(url,method,mode),undefined);
  assert.deepEqual(await request('https://crm.example/'),{online:'https://crm.example/'});
  fail=true;
  assert.deepEqual(await request('https://crm.example/cold.js','GET','no-cors'),{fallback:'/cold.js'});
  assert.deepEqual(await request('https://crm.example/index.html'),{fallback:'/offline.html'});
});

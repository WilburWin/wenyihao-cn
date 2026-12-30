import test from 'node:test';
import assert from 'node:assert/strict';
import {route} from '../public/games/poker/link.js';

test('poker room codes keep guests and reconnects on the original backend',()=>{
  const site=new URL('https://wenyihao.cn/games/poker/');
  const direct=route(site),backup=route(site,null,true);
  assert.match(direct.room,/^0\d{5}$/);
  assert.equal(direct.url,'wss://game.wenyihao.cn/realtime/poker/'+direct.room);
  assert.match(backup.room,/^[1-9]\d{5}$/);
  assert.equal(backup.url,'wss://wenyihao.cn/api/poker/'+backup.room);
  for(const link of [direct,backup]){
    const invite=new URL('?room='+link.room,site);
    assert.equal(route(invite,invite.searchParams.get('room')).url,link.url);
    assert.equal(route(site,link.room,true).url,link.url);
  }
  const local=new URL('http://127.0.0.1:8796/games/poker/');
  assert.equal(route(local,'012345').url,'ws://127.0.0.1:8788/realtime/poker/012345');
  assert.equal(route(local,'123456').url,'ws://127.0.0.1:8796/api/poker/123456');
  assert.equal(route(local).ecs,false);
  assert.equal(route(new URL('?ecs',local)).ecs,true);
});
